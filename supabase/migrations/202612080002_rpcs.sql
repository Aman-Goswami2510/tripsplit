-- TripSplit SECURITY DEFINER RPCs

-- 1. Create Trip
create or replace function public.create_trip(
  p_name text,
  p_origin text,
  p_destination text,
  p_start_date date,
  p_end_date date,
  p_base_currency text default 'INR',
  p_display_name text default 'Trip Admin'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_trip public.trips%rowtype;
  v_member public.members%rowtype;
  v_origin_stop_id uuid;
  v_dest_stop_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED: Must be signed in';
  end if;

  insert into public.profiles (id, display_name)
  values (v_uid, coalesce(nullif(trim(p_display_name), ''), 'Traveler'))
  on conflict (id) do update set display_name = excluded.display_name, updated_at = now();

  insert into public.trips (name, origin, destination, start_date, end_date, base_currency, created_by)
  values (trim(p_name), trim(p_origin), trim(p_destination), p_start_date, p_end_date, p_base_currency, v_uid)
  returning * into v_trip;

  insert into public.members (trip_id, user_id, display_name, role, joined_at)
  values (v_trip.id, v_uid, coalesce(nullif(trim(p_display_name), ''), 'Trip Admin'), 'admin', v_trip.start_date::timestamptz)
  returning * into v_member;

  insert into public.stops (trip_id, position, name, arrive_mode)
  values (v_trip.id, 0, trim(p_origin), null)
  returning id into v_origin_stop_id;

  insert into public.stops (trip_id, position, name, arrive_mode)
  values (v_trip.id, 1, trim(p_destination), 'car')
  returning id into v_dest_stop_id;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, payload)
  values (v_trip.id, v_member.id, 'trip_created', 'trip', v_trip.id, jsonb_build_object('name', v_trip.name));

  return jsonb_build_object('trip', to_jsonb(v_trip), 'member', to_jsonb(v_member));
end;
$$;

-- 2. Join Trip
create or replace function public.join_trip(
  p_join_code text,
  p_display_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_trip public.trips%rowtype;
  v_member public.members%rowtype;
  v_clean_name text := coalesce(nullif(trim(p_display_name), ''), 'Traveler');
  v_day_num int;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED: Must be signed in';
  end if;

  select * into v_trip
  from public.trips
  where upper(join_code) = upper(trim(p_join_code));

  if not found then
    raise exception 'NOT_FOUND: Invalid join code';
  end if;

  insert into public.profiles (id, display_name)
  values (v_uid, v_clean_name)
  on conflict (id) do update set display_name = excluded.display_name, updated_at = now();

  select * into v_member
  from public.members
  where trip_id = v_trip.id and user_id = v_uid;

  if found then
    return jsonb_build_object('trip', to_jsonb(v_trip), 'member', to_jsonb(v_member), 'already_member', true);
  end if;

  if v_trip.status = 'closed' then
    raise exception 'TRIP_CLOSED: Cannot join a closed trip';
  end if;

  insert into public.members (trip_id, user_id, display_name, role, joined_at)
  values (v_trip.id, v_uid, v_clean_name, 'member', now())
  returning * into v_member;

  v_day_num := greatest(1, ((v_member.joined_at at time zone 'Asia/Kolkata')::date - v_trip.start_date) + 1);

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, payload)
  values (
    v_trip.id,
    v_member.id,
    'member_joined',
    'member',
    v_member.id,
    jsonb_build_object('display_name', v_member.display_name, 'day', v_day_num)
  );

  return jsonb_build_object('trip', to_jsonb(v_trip), 'member', to_jsonb(v_member), 'already_member', false);
end;
$$;

-- 3. Save Expense (Create or Update with optimistic locking + eligibility + exact sum check)
create or replace function public.save_expense(
  p_expense_id uuid,
  p_trip_id uuid,
  p_title text,
  p_amount_minor bigint,
  p_category text,
  p_expense_at timestamptz,
  p_paid_by uuid,
  p_split_type text,
  p_is_fixed boolean,
  p_status text,
  p_stop_id uuid,
  p_notes text,
  p_receipt_path text,
  p_expected_version integer,
  p_participants jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller public.members%rowtype;
  v_trip public.trips%rowtype;
  v_expense public.expenses%rowtype;
  v_sum bigint := 0;
  v_item jsonb;
  v_member public.members%rowtype;
  v_share bigint;
  v_override boolean;
  v_eligible boolean;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED: Must be signed in';
  end if;

  select * into v_trip from public.trips where id = p_trip_id;
  if not found then
    raise exception 'NOT_FOUND: Trip not found';
  end if;
  if v_trip.status <> 'active' then
    raise exception 'TRIP_CLOSED: Trip is closed';
  end if;

  select * into v_caller from public.members where trip_id = p_trip_id and user_id = v_uid;
  if not found then
    raise exception 'FORBIDDEN: Not a member of this trip';
  end if;

  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'INVALID_AMOUNT: Amount must be positive';
  end if;

  if not exists (select 1 from public.members where id = p_paid_by and trip_id = p_trip_id) then
    raise exception 'INVALID_PAYER: Payer does not belong to this trip';
  end if;

  if p_participants is null or jsonb_array_length(p_participants) = 0 then
    raise exception 'INVALID_PARTICIPANTS: At least one participant required';
  end if;

  -- Validate every participant's sum and eligibility
  for v_item in select * from jsonb_array_elements(p_participants)
  loop
    v_share := (v_item->>'share_minor')::bigint;
    v_override := coalesce((v_item->>'explicit_override')::boolean, false);

    if v_share < 0 then
      raise exception 'INVALID_SHARE: Share cannot be negative';
    end if;

    select * into v_member
    from public.members
    where id = (v_item->>'member_id')::uuid and trip_id = p_trip_id;

    if not found then
      raise exception 'INVALID_PARTICIPANT: Member does not belong to trip';
    end if;

    v_eligible := (p_expense_at >= v_member.joined_at)
                  and (v_member.left_at is null or p_expense_at < v_member.left_at);

    if not v_eligible then
      if not v_override then
        raise exception 'INELIGIBLE_MEMBER: % is not eligible at this expense time', v_member.display_name;
      end if;
      if v_caller.role <> 'admin' then
        raise exception 'FORBIDDEN_OVERRIDE: Only Trip Admins can override member eligibility';
      end if;
    end if;

    v_sum := v_sum + v_share;
  end loop;

  if v_sum <> p_amount_minor then
    raise exception 'SUM_MISMATCH: Participant shares (%) do not equal amount (%)', v_sum, p_amount_minor;
  end if;

  if p_expense_id is null then
    insert into public.expenses (
      trip_id, title, amount_minor, category, expense_at, paid_by,
      split_type, is_fixed, status, stop_id, notes, receipt_path, created_by
    ) values (
      p_trip_id, trim(p_title), p_amount_minor, p_category, p_expense_at, p_paid_by,
      p_split_type, coalesce(p_is_fixed, false), coalesce(p_status, 'confirmed'), p_stop_id,
      coalesce(p_notes, ''), p_receipt_path, v_uid
    )
    returning * into v_expense;
  else
    select * into v_expense from public.expenses where id = p_expense_id and trip_id = p_trip_id;
    if not found then
      raise exception 'NOT_FOUND: Expense not found';
    end if;
    if v_expense.created_by <> v_uid and v_caller.role <> 'admin' then
      raise exception 'FORBIDDEN: Only the creator or an admin can edit this expense';
    end if;
    if p_expected_version is not null and v_expense.version <> p_expected_version then
      raise exception 'CONFLICT: Someone just changed this expense';
    end if;

    update public.expenses
    set title = trim(p_title),
        amount_minor = p_amount_minor,
        category = p_category,
        expense_at = p_expense_at,
        paid_by = p_paid_by,
        split_type = p_split_type,
        is_fixed = coalesce(p_is_fixed, false),
        status = coalesce(p_status, 'confirmed'),
        stop_id = p_stop_id,
        notes = coalesce(p_notes, ''),
        receipt_path = coalesce(p_receipt_path, receipt_path),
        updated_at = now(),
        version = version + 1
    where id = p_expense_id
    returning * into v_expense;

    delete from public.expense_participants where expense_id = v_expense.id;
  end if;

  insert into public.expense_participants (expense_id, member_id, share_minor, explicit_override)
  select
    v_expense.id,
    (elem->>'member_id')::uuid,
    (elem->>'share_minor')::bigint,
    coalesce((elem->>'explicit_override')::boolean, false)
  from jsonb_array_elements(p_participants) as elem;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, payload)
  values (
    p_trip_id,
    v_caller.id,
    case when p_expense_id is null then 'expense_added' else 'expense_updated' end,
    'expense',
    v_expense.id,
    jsonb_build_object('title', v_expense.title, 'amount_minor', v_expense.amount_minor, 'status', v_expense.status)
  );

  return to_jsonb(v_expense);
end;
$$;

-- 4. Delete Expense
create or replace function public.delete_expense(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_expense public.expenses%rowtype;
  v_caller public.members%rowtype;
begin
  select * into v_expense from public.expenses where id = p_expense_id;
  if not found then
    raise exception 'NOT_FOUND: Expense not found';
  end if;
  if not public.is_trip_active(v_expense.trip_id) then
    raise exception 'TRIP_CLOSED: Trip is closed';
  end if;

  select * into v_caller from public.members where trip_id = v_expense.trip_id and user_id = v_uid;
  if not found then
    raise exception 'FORBIDDEN: Not a trip member';
  end if;
  if v_expense.created_by <> v_uid and v_caller.role <> 'admin' then
    raise exception 'FORBIDDEN: Only creator or admin can delete';
  end if;

  delete from public.expenses where id = p_expense_id;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, payload)
  values (v_expense.trip_id, v_caller.id, 'expense_deleted', 'expense', p_expense_id, jsonb_build_object('title', v_expense.title));
end;
$$;

-- 5. Insert Stop At (mid-route or end, inherits split leg's arrive_mode)
create or replace function public.insert_stop_at(
  p_trip_id uuid,
  p_position integer,
  p_name text,
  p_lat double precision default null,
  p_lng double precision default null,
  p_arrival_at timestamptz default null,
  p_departure_at timestamptz default null,
  p_stay_minutes integer default null,
  p_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller public.members%rowtype;
  v_split_mode text;
  v_new_stop public.stops%rowtype;
  v_max_pos integer;
begin
  if not public.is_trip_active(p_trip_id) then
    raise exception 'TRIP_CLOSED: Trip is closed';
  end if;
  select * into v_caller from public.members where trip_id = p_trip_id and user_id = v_uid;
  if not found then
    raise exception 'FORBIDDEN: Not a trip member';
  end if;

  select coalesce(max(position), -1) into v_max_pos from public.stops where trip_id = p_trip_id;
  if p_position < 0 or p_position > v_max_pos + 1 then
    raise exception 'INVALID_POSITION: Position out of range';
  end if;

  -- Determine inherited arrive_mode from the stop currently at p_position (if inserting in middle)
  if p_position = 0 then
    v_split_mode := null;
  elsif p_position <= v_max_pos then
    select arrive_mode into v_split_mode from public.stops where trip_id = p_trip_id and position = p_position;
    v_split_mode := coalesce(v_split_mode, 'car');
  else
    v_split_mode := 'car';
  end if;

  -- Shift existing stops at >= p_position
  update public.stops
  set position = position + 1,
      arrive_mode = case when position = 0 and p_position = 0 then coalesce(arrive_mode, 'car') else arrive_mode end,
      version = version + 1
  where trip_id = p_trip_id and position >= p_position;

  insert into public.stops (
    trip_id, position, name, lat, lng, arrival_at, departure_at, stay_minutes, notes, arrive_mode
  ) values (
    p_trip_id, p_position, trim(p_name), p_lat, p_lng, p_arrival_at, p_departure_at, p_stay_minutes, coalesce(p_notes, ''), v_split_mode
  )
  returning * into v_new_stop;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, payload)
  values (p_trip_id, v_caller.id, 'stop_inserted', 'stop', v_new_stop.id, jsonb_build_object('name', v_new_stop.name, 'position', p_position));

  return to_jsonb(v_new_stop);
end;
$$;

-- 6. Reorder Stops (atomic transaction)
create or replace function public.reorder_stops(
  p_trip_id uuid,
  p_ordered_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller public.members%rowtype;
  v_count integer;
  v_idx integer;
  v_id uuid;
begin
  if not public.is_trip_active(p_trip_id) then
    raise exception 'TRIP_CLOSED: Trip is closed';
  end if;
  select * into v_caller from public.members where trip_id = p_trip_id and user_id = v_uid;
  if not found then
    raise exception 'FORBIDDEN: Not a trip member';
  end if;

  select count(*) into v_count from public.stops where trip_id = p_trip_id;
  if coalesce(array_length(p_ordered_ids, 1), 0) <> v_count then
    raise exception 'INVALID_REORDER: Must include all trip stops';
  end if;

  for v_idx in 1..v_count loop
    v_id := p_ordered_ids[v_idx];
    update public.stops
    set position = v_idx - 1,
        arrive_mode = case when v_idx = 1 then null else coalesce(arrive_mode, 'car') end,
        version = version + 1
    where id = v_id and trip_id = p_trip_id;
  end loop;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, payload)
  values (p_trip_id, v_caller.id, 'stops_reordered', 'trip', p_trip_id, jsonb_build_object('count', v_count));
end;
$$;

-- 7. Mark Member Left / Reactivate / Update Role
create or replace function public.mark_member_left(
  p_member_id uuid,
  p_left_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_target public.members%rowtype;
  v_caller public.members%rowtype;
  v_other_admins integer;
begin
  select * into v_target from public.members where id = p_member_id;
  if not found then
    raise exception 'NOT_FOUND: Member not found';
  end if;
  if not public.is_trip_active(v_target.trip_id) then
    raise exception 'TRIP_CLOSED: Trip is closed';
  end if;

  select * into v_caller from public.members where trip_id = v_target.trip_id and user_id = v_uid;
  if not found or v_caller.role <> 'admin' then
    raise exception 'FORBIDDEN: Admin only';
  end if;

  if v_target.role = 'admin' then
    select count(*) into v_other_admins
    from public.members
    where trip_id = v_target.trip_id and role = 'admin' and id <> v_target.id and left_at is null;
    if v_other_admins = 0 then
      raise exception 'LAST_ADMIN: Cannot mark the last active admin as left';
    end if;
  end if;

  update public.members set left_at = p_left_at where id = p_member_id returning * into v_target;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, payload)
  values (v_target.trip_id, v_caller.id, 'member_left', 'member', v_target.id, jsonb_build_object('display_name', v_target.display_name, 'left_at', p_left_at));

  return to_jsonb(v_target);
end;
$$;

create or replace function public.reactivate_member(p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_target public.members%rowtype;
  v_caller public.members%rowtype;
begin
  select * into v_target from public.members where id = p_member_id;
  if not found then raise exception 'NOT_FOUND: Member not found'; end if;
  if not public.is_trip_active(v_target.trip_id) then raise exception 'TRIP_CLOSED: Trip is closed'; end if;
  select * into v_caller from public.members where trip_id = v_target.trip_id and user_id = v_uid;
  if not found or v_caller.role <> 'admin' then raise exception 'FORBIDDEN: Admin only'; end if;

  update public.members set left_at = null where id = p_member_id returning * into v_target;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, payload)
  values (v_target.trip_id, v_caller.id, 'member_reactivated', 'member', v_target.id, jsonb_build_object('display_name', v_target.display_name));

  return to_jsonb(v_target);
end;
$$;

create or replace function public.update_member_role(p_member_id uuid, p_role text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_target public.members%rowtype;
  v_caller public.members%rowtype;
  v_other_admins integer;
begin
  if p_role not in ('admin', 'member') then raise exception 'INVALID_ROLE: Invalid role'; end if;
  select * into v_target from public.members where id = p_member_id;
  if not found then raise exception 'NOT_FOUND: Member not found'; end if;
  if not public.is_trip_active(v_target.trip_id) then raise exception 'TRIP_CLOSED: Trip is closed'; end if;
  select * into v_caller from public.members where trip_id = v_target.trip_id and user_id = v_uid;
  if not found or v_caller.role <> 'admin' then raise exception 'FORBIDDEN: Admin only'; end if;

  if v_target.role = 'admin' and p_role = 'member' then
    select count(*) into v_other_admins from public.members where trip_id = v_target.trip_id and role = 'admin' and id <> v_target.id;
    if v_other_admins = 0 then
      raise exception 'LAST_ADMIN: Cannot demote the last admin';
    end if;
  end if;

  update public.members set role = p_role where id = p_member_id returning * into v_target;
  return to_jsonb(v_target);
end;
$$;

-- 8. Close / Reopen Trip / Regenerate Join Code / Toggle Settlement
create or replace function public.close_trip(
  p_trip_id uuid,
  p_settlements jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller public.members%rowtype;
  v_trip public.trips%rowtype;
begin
  select * into v_caller from public.members where trip_id = p_trip_id and user_id = v_uid;
  if not found or v_caller.role <> 'admin' then
    raise exception 'FORBIDDEN: Admin only';
  end if;

  update public.trips
  set status = 'closed', closed_at = now(), version = version + 1
  where id = p_trip_id
  returning * into v_trip;

  delete from public.settlements where trip_id = p_trip_id;

  if jsonb_array_length(p_settlements) > 0 then
    insert into public.settlements (trip_id, from_member, to_member, amount_minor, settled)
    select
      p_trip_id,
      (s->>'from')::uuid,
      (s->>'to')::uuid,
      (s->>'amount')::bigint,
      false
    from jsonb_array_elements(p_settlements) as s;
  end if;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, payload)
  values (p_trip_id, v_caller.id, 'trip_closed', 'trip', p_trip_id, '{}'::jsonb);

  return to_jsonb(v_trip);
end;
$$;

create or replace function public.reopen_trip(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller public.members%rowtype;
  v_trip public.trips%rowtype;
begin
  select * into v_caller from public.members where trip_id = p_trip_id and user_id = v_uid;
  if not found or v_caller.role <> 'admin' then
    raise exception 'FORBIDDEN: Admin only';
  end if;

  update public.trips
  set status = 'active', closed_at = null, version = version + 1
  where id = p_trip_id
  returning * into v_trip;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, payload)
  values (p_trip_id, v_caller.id, 'trip_reopened', 'trip', p_trip_id, '{}'::jsonb);

  return to_jsonb(v_trip);
end;
$$;

create or replace function public.regenerate_join_code(p_trip_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller public.members%rowtype;
  v_new_code text;
begin
  select * into v_caller from public.members where trip_id = p_trip_id and user_id = v_uid;
  if not found or v_caller.role <> 'admin' then
    raise exception 'FORBIDDEN: Admin only';
  end if;

  v_new_code := public.generate_join_code();
  update public.trips set join_code = v_new_code, version = version + 1 where id = p_trip_id;
  return v_new_code;
end;
$$;

create or replace function public.toggle_settlement(p_settlement_id uuid, p_settled boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_s public.settlements%rowtype;
begin
  select * into v_s from public.settlements where id = p_settlement_id;
  if not found then raise exception 'NOT_FOUND: Settlement not found'; end if;
  if not public.is_trip_member(v_s.trip_id) then raise exception 'FORBIDDEN: Not a trip member'; end if;

  update public.settlements
  set settled = p_settled, settled_at = case when p_settled then now() else null end
  where id = p_settlement_id
  returning * into v_s;

  return to_jsonb(v_s);
end;
$$;

-- 9. Create Demo Trip (clones exact Rajasthan Trip scenario as a fresh editable copy)
create or replace function public.create_demo_trip(p_display_name text default 'Aman')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_trip public.trips%rowtype;
  v_aman uuid;
  v_riya uuid;
  v_karan uuid;
  v_neha uuid;
  v_stop_delhi uuid;
  v_stop_jaipur uuid;
  v_stop_ajmer uuid;
  v_stop_pushkar uuid;
  v_stop_udaipur uuid;
  v_exp_hotel uuid;
  v_exp_dinner uuid;
  v_exp_scooter uuid;
  v_start date := '2026-12-01';
  v_d1 timestamptz := '2026-12-01T08:00:00+05:30';
  v_d2 timestamptz := '2026-12-02T20:00:00+05:30';
  v_d3 timestamptz := '2026-12-03T11:00:00+05:30';
  v_d4_join timestamptz := '2026-12-04T09:00:00+05:30';
  v_d4_exp timestamptz := '2026-12-04T14:00:00+05:30';
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED: Must be signed in';
  end if;

  insert into public.profiles (id, display_name)
  values (v_uid, coalesce(nullif(trim(p_display_name), ''), 'Aman'))
  on conflict (id) do update set display_name = excluded.display_name, updated_at = now();

  insert into public.trips (name, origin, destination, start_date, end_date, base_currency, created_by)
  values ('Rajasthan Trip', 'Delhi', 'Udaipur', v_start, v_start + 5, 'INR', v_uid)
  returning * into v_trip;

  -- Members: Aman (current user, admin), Riya, Karan (Day 1), Neha (Day 4)
  insert into public.members (trip_id, user_id, display_name, role, joined_at, is_demo)
  values (v_trip.id, v_uid, coalesce(nullif(trim(p_display_name), ''), 'Aman'), 'admin', v_d1, true)
  returning id into v_aman;

  insert into public.members (trip_id, user_id, display_name, role, joined_at, is_demo)
  values (v_trip.id, null, 'Riya', 'member', v_d1, true)
  returning id into v_riya;

  insert into public.members (trip_id, user_id, display_name, role, joined_at, is_demo)
  values (v_trip.id, null, 'Karan', 'member', v_d1, true)
  returning id into v_karan;

  insert into public.members (trip_id, user_id, display_name, role, joined_at, is_demo)
  values (v_trip.id, null, 'Neha', 'member', v_d4_join, true)
  returning id into v_neha;

  -- Stops: Delhi -> Jaipur (train) -> Ajmer (cab, inserted Day 3) -> Pushkar (cab) -> Udaipur (bus)
  insert into public.stops (trip_id, position, name, lat, lng, arrival_at, departure_at, stay_minutes, notes, arrive_mode)
  values (v_trip.id, 0, 'Delhi', 28.6139, 77.2090, v_d1, '2026-12-01T09:00:00+05:30', 60, 'Meet at New Delhi Railway Station', null)
  returning id into v_stop_delhi;

  insert into public.stops (trip_id, position, name, lat, lng, arrival_at, departure_at, stay_minutes, notes, arrive_mode)
  values (v_trip.id, 1, 'Jaipur', 26.9124, 75.7873, '2026-12-01T14:00:00+05:30', '2026-12-03T09:00:00+05:30', 2580, 'Amer Fort, Hawa Mahal & Chokhi Dhani', 'train')
  returning id into v_stop_jaipur;

  insert into public.stops (trip_id, position, name, lat, lng, arrival_at, departure_at, stay_minutes, notes, arrive_mode)
  values (v_trip.id, 2, 'Ajmer', 26.4499, 74.6399, v_d3, '2026-12-03T15:00:00+05:30', 240, 'Added mid-trip on Day 3', 'car')
  returning id into v_stop_ajmer;

  insert into public.stops (trip_id, position, name, lat, lng, arrival_at, departure_at, stay_minutes, notes, arrive_mode)
  values (v_trip.id, 3, 'Pushkar', 26.4897, 74.5511, '2026-12-03T16:00:00+05:30', '2026-12-04T18:00:00+05:30', 1560, 'Neha joins here on Day 4; scooter rental', 'car')
  returning id into v_stop_pushkar;

  insert into public.stops (trip_id, position, name, lat, lng, arrival_at, departure_at, stay_minutes, notes, arrive_mode)
  values (v_trip.id, 4, 'Udaipur', 24.5854, 73.7125, '2026-12-05T07:00:00+05:30', '2026-12-06T20:00:00+05:30', 2220, 'Lake Pichola & City Palace', 'bus')
  returning id into v_stop_udaipur;

  -- Expense 1: Jaipur Hotel Rs 9,000 (900000 paise), fixed, Aman paid, shared by Aman, Riya, Karan
  insert into public.expenses (trip_id, title, amount_minor, category, expense_at, paid_by, split_type, is_fixed, status, stop_id, notes, created_by)
  values (v_trip.id, 'Jaipur Heritage Hotel', 900000, 'stay', v_d1, v_aman, 'equal', true, 'confirmed', v_stop_jaipur, '2 nights pre-booked', v_uid)
  returning id into v_exp_hotel;

  insert into public.expense_participants (expense_id, member_id, share_minor, explicit_override) values
    (v_exp_hotel, v_aman, 300000, false),
    (v_exp_hotel, v_riya, 300000, false),
    (v_exp_hotel, v_karan, 300000, false);

  -- Expense 2: Jaipur Dinner Rs 2,400 (240000 paise), Day 2, Riya paid, shared by Aman, Riya, Karan
  insert into public.expenses (trip_id, title, amount_minor, category, expense_at, paid_by, split_type, is_fixed, status, stop_id, notes, created_by)
  values (v_trip.id, 'Jaipur Rooftop Dinner', 240000, 'food', v_d2, v_riya, 'equal', false, 'confirmed', v_stop_jaipur, 'Dal Baati Churma night', v_uid)
  returning id into v_exp_dinner;

  insert into public.expense_participants (expense_id, member_id, share_minor, explicit_override) values
    (v_exp_dinner, v_aman, 80000, false),
    (v_exp_dinner, v_riya, 80000, false),
    (v_exp_dinner, v_karan, 80000, false);

  -- Expense 3: Scooter Rental Rs 1,200 (120000 paise), Day 4, Karan paid, shared by all 4
  insert into public.expenses (trip_id, title, amount_minor, category, expense_at, paid_by, split_type, is_fixed, status, stop_id, notes, created_by)
  values (v_trip.id, 'Pushkar Scooter Rental', 120000, 'transport', v_d4_exp, v_karan, 'equal', false, 'confirmed', v_stop_pushkar, '4 scooters for the day', v_uid)
  returning id into v_exp_scooter;

  insert into public.expense_participants (expense_id, member_id, share_minor, explicit_override) values
    (v_exp_scooter, v_aman, 30000, false),
    (v_exp_scooter, v_riya, 30000, false),
    (v_exp_scooter, v_karan, 30000, false),
    (v_exp_scooter, v_neha, 30000, false);

  -- Activity log
  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, payload) values
    (v_trip.id, v_aman, 'trip_created', 'trip', v_trip.id, jsonb_build_object('name', 'Rajasthan Trip')),
    (v_trip.id, v_aman, 'expense_added', 'expense', v_exp_hotel, jsonb_build_object('title', 'Jaipur Heritage Hotel', 'amount_minor', 900000)),
    (v_trip.id, v_riya, 'expense_added', 'expense', v_exp_dinner, jsonb_build_object('title', 'Jaipur Rooftop Dinner', 'amount_minor', 240000)),
    (v_trip.id, v_aman, 'stop_inserted', 'stop', v_stop_ajmer, jsonb_build_object('name', 'Ajmer', 'position', 2)),
    (v_trip.id, v_neha, 'member_joined', 'member', v_neha, jsonb_build_object('display_name', 'Neha', 'day', 4)),
    (v_trip.id, v_karan, 'expense_added', 'expense', v_exp_scooter, jsonb_build_object('title', 'Pushkar Scooter Rental', 'amount_minor', 120000));

  return jsonb_build_object('trip', to_jsonb(v_trip));
end;
$$;
