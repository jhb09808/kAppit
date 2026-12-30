/**
 * What Kap says, and what he is asking for when he says it.
 *
 * Kept apart from the screen because it is writing, not code: the wording is
 * the thing most likely to change, and it should be possible to change it
 * without reading a component.
 */

export interface Answers {
  name: string;
  bornPh: boolean | null;
  province: string;
  town: string;
  from: string;
  badges: string[];
  bio: string;
  photos: File[];
  location: boolean | null;
}

export const BLANK: Answers = {
  name: "",
  bornPh: null,
  province: "",
  town: "",
  from: "",
  badges: [],
  bio: "",
  photos: [],
  location: null,
};

export type Kind =
  | "continue"   // nothing asked; a tap moves on
  | "text"
  | "homePh"     // province and town together
  | "longtext"
  | "choice"
  | "tiles"
  | "photos";

export interface Beat {
  id: string;
  say: string;
  kind: Kind;
  field?: keyof Answers;
  placeholder?: string;
  options?: [string, string];
  tiles?: readonly string[];
  /** Beats with no `when` always run. */
  when?: (a: Answers) => boolean;
  /** Skip is offered from the beat that promises it, and on every one after. */
  skippable?: boolean;
}

export const BADGES = [
  "New arrival",
  "Open to friends",
  "Open to dating",
  "Loves to cook",
  "Student",
  "Ate / Kuya",
] as const;

export const BEATS: Beat[] = [
  {
    id: "hello",
    kind: "continue",
    say: "**Maligayang pagdating.** That's welcome, in Tagalog.",
  },
  {
    id: "forwhom",
    kind: "continue",
    say: "Kababayan, or Filipino at heart. You belong here either way.",
  },
  {
    id: "what",
    kind: "continue",
    say: "kAppit is a map of who's already near you. The kababayan down the road, someone cooking too much on a Sunday, the place you'd never have found on your own.",
  },
  {
    id: "how",
    kind: "continue",
    skippable: true,
    say: "Takes a minute to get you on it. I'll ask, you answer, and skip anything you'd rather not say.",
  },
  {
    id: "name",
    kind: "text",
    field: "name",
    placeholder: "Jerome B.",
    skippable: true,
    say: "What should I call you? Whatever your friends use is fine.",
  },
  /* One question where there were two. Asking everybody for a province and
     then telling them it was optional quietly made anyone born abroad the
     exception. This asks something everyone can answer, and each answer gets
     the field that actually fits it. */
  {
    id: "bornph",
    kind: "choice",
    field: "bornPh",
    options: ["Yes", "No"],
    skippable: true,
    say: "Were you born in the Philippines?",
  },
  {
    id: "homeph",
    kind: "homePh",
    skippable: true,
    when: (a) => a.bornPh === true,
    say: "Whereabouts? The province first, then your city or town.",
  },
  {
    id: "homeworld",
    kind: "text",
    field: "from",
    placeholder: "Daly City, California",
    skippable: true,
    when: (a) => a.bornPh === false,
    say: "Then where are you from? Anywhere in the world, written however you'd say it.",
  },
  {
    id: "badges",
    kind: "tiles",
    field: "badges",
    tiles: BADGES,
    skippable: true,
    say: "So what brings you here? Pick as many as fit, these go on your pin.",
  },
  {
    id: "bio",
    kind: "longtext",
    field: "bio",
    placeholder: "Landed in August. Looking for people to watch ball with.",
    skippable: true,
    say: "Tell me something about yourself. What would you say to someone next to you on the jeepney?",
  },
  {
    id: "photos",
    kind: "photos",
    skippable: true,
    say: "Put a face to it? A pin with a face gets a kapit. One with initials usually doesn't.",
  },
  {
    id: "location",
    kind: "choice",
    field: "location",
    options: ["Put me on the map", "Not yet"],
    skippable: true,
    say: "Last one. Can I put you on the map? Your pin sits in your general area, never on your address.",
  },
  {
    id: "nolocation",
    kind: "continue",
    skippable: true,
    when: (a) => a.location === false,
    say: "Fair enough. You can see everyone and read every profile, you just won't show up yourself, so nobody can kapit you. Turn it on from Settings whenever you like.",
  },
  {
    id: "done",
    kind: "choice",
    options: ["Make an account", "Later, take me to the map"],
    say: "You're on the map. **Sakay na, kapit na!**",
  },
];

/** The beats this set of answers actually leads through. */
export const pathFor = (a: Answers) => BEATS.filter((b) => !b.when || b.when(a));
