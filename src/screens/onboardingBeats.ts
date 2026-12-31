/**
 * What Kap says, and what he is asking for when he says it.
 *
 * Kept apart from the screen because it is writing, not code: the wording is
 * the thing most likely to change, and it should be possible to change it
 * without reading a component.
 */

export interface Answers {
  /* False once the account itself supplied a date of birth, which email
     signup does and OAuth does not. Decides whether Kap has to ask. */
  needsBirthday: boolean;
  name: string;
  birthday: string;        // yyyy-mm-dd, the value an <input type="date"> gives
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
  needsBirthday: true,
  name: "",
  birthday: "",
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
  | "date"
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
  /**
   * The account step runs after this beat.
   *
   * It sits here rather than at the start because the four beats before it are
   * the reason to make an account at all: the film, the welcome, and Kap
   * explaining what kAppit is and that this takes a minute. Asked before any
   * of that, it is a wall in front of an app nobody can describe yet. Asked
   * after, it is the next step in something already underway.
   *
   * It also sits before every beat that collects an answer, so there is a real
   * account to write each answer into as it is given, and leaving halfway
   * loses only the unanswered half.
   */
  gate?: boolean;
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
    gate: true,          /* the account step goes here, after the explaining */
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
    /**
     * Not optional, and not skippable, which is the only beat here that isn't.
     *
     * Both public views gate on birth_date: no date means no pin and no
     * profile card, so an onboarding that lets this slide produces somebody
     * who filled in everything and is still invisible to the whole app. The
     * check below is the same one the database runs, moved forward so the
     * answer comes with a reason rather than a profile that silently does
     * nothing.
     */
    id: "birthday",
    kind: "date",
    when: (a) => a.needsBirthday,
    field: "birthday",
    say: "When's your birthday? kAppit is **18 and over**, and I need this before I can put you on the map. Nobody sees the date.",
  },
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
    /* The account was made before the questions, so there is nothing left to
       offer here. A tap goes to the map. */
    id: "done",
    kind: "continue",
    say: "You're on the map. **Sakay na, kapit na!**",
  },
];

/** The beats this set of answers actually leads through. */
export const pathFor = (a: Answers) => BEATS.filter((b) => !b.when || b.when(a));

/**
 * Where the account step sits in a given path.
 *
 * Derived rather than written down, so moving the gate beat in the list above
 * moves it everywhere. Returns -1 if no beat is marked, which would mean the
 * account step never opens, so the caller treats that as "start at the top".
 */
export function gateIndex(a: Answers): number {
  return pathFor(a).findIndex((b) => b.gate);
}
