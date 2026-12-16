-- kAppit · real Filipino businesses in the South Bay
--
-- Public places with exact coordinates, verified against Google Places in Sept 2026.
-- Unlike people and events, a business is public by nature: no jitter, no privacy band.
-- Safe to re-run; it clears the unclaimed listings first so edits upstream propagate.
--
-- Run AFTER schema.sql.

delete from businesses where owner_id is null;

insert into businesses (name, category, description, address, hours, is_filipino_owned, location) values
  ('Seafood City Supermarket', 'grocery'::business_category, 'The unofficial town square. Turon at the bakery; the food court is a low-pressure first meet-up spot.', '1420 E Plaza Blvd, National City', '7 AM – 9 PM', true, st_setsrid(st_makepoint(-117.09103, 32.67489), 4326)::geography),
  ('Jollibee', 'restaurant'::business_category, 'Chickenjoy, peach-mango pie, and the same jingle you grew up with.', '1401 E Plaza Blvd, National City', '7 AM – 11 PM', true, st_setsrid(st_makepoint(-117.09168, 32.67721), 4326)::geography),
  ('Lisa''s Filipino Cuisine', 'restaurant'::business_category, 'Turo-turo. Point at what you want.', '1210 E Plaza Blvd, National City', '8 AM – 8 PM', true, st_setsrid(st_makepoint(-117.09430, 32.67636), 4326)::geography),
  ('Manila Sunset Grille', 'restaurant'::business_category, 'Sizzling sisig and karaoke on weekends.', '925 E Plaza Blvd #111, National City', '11 AM – 9 PM', true, st_setsrid(st_makepoint(-117.09602, 32.67739), 4326)::geography),
  ('Manila Seafood Oriental Market', 'grocery'::business_category, 'Fresh bangus, live crab, and every brand of patis.', '2220 E Plaza Blvd, National City', '8 AM – 8 PM', true, st_setsrid(st_makepoint(-117.08186, 32.67744), 4326)::geography),
  ('Valerio''s Finest Bake Shop', 'bakery'::business_category, 'Pandesal at dawn. Ube ensaymada on weekends.', '2220 E Plaza Blvd J, National City', '6 AM – 7 PM', true, st_setsrid(st_makepoint(-117.08191, 32.67737), 4326)::geography),
  ('Filipino Desserts Plus', 'bakery'::business_category, 'Leche flan, sapin-sapin, cassava cake by the tray.', '2220 E Plaza Blvd Ste Q, National City', '9 AM – 7 PM', true, st_setsrid(st_makepoint(-117.08194, 32.67735), 4326)::geography),
  ('Island Pacific Supermarket', 'grocery'::business_category, 'Big grocery with a hot-food counter. Good lechon kawali.', '2720 E Plaza Blvd Ste A, National City', '7 AM – 9 PM', true, st_setsrid(st_makepoint(-117.07886, 32.68003), 4326)::geography),
  ('Tita''s Kitchenette', 'restaurant'::business_category, 'Family-run turo-turo. The kare-kare goes fast.', '2720 E Plaza Blvd E, National City', '10 AM – 8 PM', true, st_setsrid(st_makepoint(-117.07836, 32.68007), 4326)::geography),
  ('Valerio''s Bake Shop', 'bakery'::business_category, 'The Plaza Blvd branch. Spanish bread, hopia, mamon.', '2720 E Plaza Blvd Ste H, National City', '6 AM – 7 PM', true, st_setsrid(st_makepoint(-117.07825, 32.68019), 4326)::geography),
  ('Jax Chibugan', 'restaurant'::business_category, 'Silog plates all day. Cheap, fast, packed at lunch.', '3142 E Plaza Blvd Ste F, National City', '7 AM – 8 PM', true, st_setsrid(st_makepoint(-117.07228, 32.68252), 4326)::geography),
  ('Salies Place', 'bakery'::business_category, 'Small bakery, big following. Get the ube pandesal.', '3403 E Plaza Blvd A1, National City', '7 AM – 5 PM', true, st_setsrid(st_makepoint(-117.07143, 32.68441), 4326)::geography),
  ('Lola Happy Bistro', 'restaurant'::business_category, 'Comfort food, lola-style portions.', '3421 E Plaza Blvd, National City', '10 AM – 8 PM', true, st_setsrid(st_makepoint(-117.07109, 32.68510), 4326)::geography),
  ('Kujo Eats', 'restaurant'::business_category, 'Modern Filipino. Date-night friendly.', '3400 E 8th St Ste 115, National City', '11 AM – 9 PM', true, st_setsrid(st_makepoint(-117.07183, 32.68515), 4326)::geography),
  ('Manila Bistro', 'restaurant'::business_category, 'Sit-down Filipino with a full menu.', '933 S Harbison Ave, National City', '11 AM – 9 PM', true, st_setsrid(st_makepoint(-117.07404, 32.68345), 4326)::geography),
  ('Valerio''s 1979', 'bakery'::business_category, 'The original. Since 1979.', '1631 E 8th St #1, National City', '6 AM – 7 PM', true, st_setsrid(st_makepoint(-117.08990, 32.68090), 4326)::geography),
  ('Villa Manila', 'restaurant'::business_category, 'Old-school. Crispy pata and halo-halo.', '500 E 8th St, National City', '10 AM – 9 PM', true, st_setsrid(st_makepoint(-117.10157, 32.67712), 4326)::geography),
  ('Fiesta Pinoy', 'restaurant'::business_category, 'Party trays and catering for your next salu-salo.', '550 E 8th St #9, National City', '9 AM – 8 PM', true, st_setsrid(st_makepoint(-117.10095, 32.67691), 4326)::geography),
  ('Zarlitos Family Restaurant', 'restaurant'::business_category, 'Breakfast silogs, big portions.', '505 E 8th St, National City', '7 AM – 8 PM', true, st_setsrid(st_makepoint(-117.10152, 32.67763), 4326)::geography),
  ('Seafood City Supermarket', 'grocery'::business_category, 'The Chula Vista branch on Orange Ave.', '285 E Orange Ave, Chula Vista', '7 AM – 9 PM', true, st_setsrid(st_makepoint(-117.04093, 32.60511), 4326)::geography),
  ('Jochi Resto Grill', 'restaurant'::business_category, 'Grilled everything. Inihaw na liempo is the move.', '289 E Orange Ave, Chula Vista', '10 AM – 9 PM', true, st_setsrid(st_makepoint(-117.04006, 32.60526), 4326)::geography),
  ('Starbread Bakery', 'bakery'::business_category, 'Señorita bread, still warm, by the dozen.', '520 Broadway #2, Chula Vista', '7 AM – 8 PM', true, st_setsrid(st_makepoint(-117.08981, 32.63015), 4326)::geography),
  ('JNC Pinoy Foodmart', 'grocery'::business_category, 'Otay Lakes grocery with a cooked-food counter.', '943 Otay Lakes Rd #D, Chula Vista', '8 AM – 8 PM', true, st_setsrid(st_makepoint(-116.99299, 32.64159), 4326)::geography),
  ('Halo Halo Cafe', 'restaurant'::business_category, 'Halo-halo, of course, plus silogs and merienda.', '1392 E Palomar St #303, Chula Vista', '9 AM – 8 PM', true, st_setsrid(st_makepoint(-116.99720, 32.62336), 4326)::geography),
  ('Pansang''s Filipino Cuisine', 'restaurant'::business_category, 'Eastlake''s Filipino spot. Good for groups.', '2260 Otay Lakes Rd #103, Chula Vista', '10 AM – 8 PM', true, st_setsrid(st_makepoint(-116.96569, 32.64669), 4326)::geography),
  ('EsKiNiTa', 'restaurant'::business_category, 'Tiny, loved, 4.9 stars. Go before it gets discovered.', '1840 Coronado Ave, San Diego', '11 AM – 8 PM', true, st_setsrid(st_makepoint(-117.09417, 32.57725), 4326)::geography);

select count(*) || ' businesses loaded' as result from businesses;
