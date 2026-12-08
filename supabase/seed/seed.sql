-- TripSplit Seed Reference
-- Note: In production, each user clicks "Try demo trip" which invokes the
-- `public.create_demo_trip(display_name)` SECURITY DEFINER RPC to clone an
-- isolated, editable copy of the Rajasthan Trip scenario:
--   * Rajasthan Trip (Day 1-6): Delhi -> Jaipur (train) -> Ajmer (cab) -> Pushkar (cab) -> Udaipur (bus)
--   * Members: Aman (admin, Day 1), Riya (Day 1), Karan (Day 1), Neha (Day 4)
--   * Expenses:
--       1. Jaipur Heritage Hotel: Rs 9,000 (900000 paise), fixed, Aman paid, split 3 ways (300000 each)
--       2. Jaipur Rooftop Dinner: Rs 2,400 (240000 paise), Day 2, Riya paid, split 3 ways (80000 each)
--       3. Pushkar Scooter Rental: Rs 1,200 (120000 paise), Day 4, Karan paid, split 4 ways (30000 each)
--   * Expected Nets: Aman +490000 (+Rs 4,900), Riya -170000 (-Rs 1,700), Karan -290000 (-Rs 2,900), Neha -30000 (-Rs 300)
--   * Expected Settlement (3 transfers): Riya -> Aman 170000, Karan -> Aman 290000, Neha -> Aman 30000

select 1;
