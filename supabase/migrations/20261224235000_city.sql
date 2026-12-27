-- Where you're from, in two parts.
--
-- region_ph was one free text box, so it collected a mix of provinces
-- ("Cavite"), regions ("Bicol", "Ilocos") and cities ("Manila", "Quezon
-- City"). Two people from the same province could write it three ways, which
-- sorts kababayan into separate piles in the "where they're from" filter and
-- makes someone from your own province invisible to you.
--
-- So: the province becomes a choice from a fixed list of 82, and the city or
-- town stays free text, because there are over sixteen hundred of those and
-- nobody wants to scroll them.
--
-- region_ph keeps its name and its meaning as the coarse one, so every filter
-- and every view that reads it keeps working. Existing values that are not
-- provinces are left alone rather than guessed at: the person picks a province
-- the next time they open their profile, and until then what they wrote still
-- shows.
--
-- The city is deliberately NOT in public_profiles. A province is a region of
-- origin; a city or town narrows a person down much further, and on a map of
-- people it is the difference between "from Camarines Sur" and a place with
-- one Filipino family in it. It is revealed to kapits only, in the next
-- migration.

alter table profiles add column if not exists city_ph text;

comment on column profiles.city_ph is
  'City or town of origin, free text. region_ph is the province, chosen from a fixed list in the client. Not public: revealed to kapits through profile_cards.';
