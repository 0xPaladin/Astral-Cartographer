// Dossier tables: the words a system readout is built from. Templates take facts only, and the
// shared core below is what every sci-fi setting starts from. Content stays English, like vocabulary.

export type DossierSlot = "place" | "people" | "power" | "pressure";

export interface DossierTables {
  /** the paragraph's sentences, one pick per slot */
  slots: Record<DossierSlot, string[]>;
  /** hook lines, keyed by the family the chart facts select */
  hooks: Record<string, string[]>;
  /** the hook's short name, used as the readout label and the Star Systems badge */
  hookLabels: Record<string, string>;
  /** the pressure each family puts on a system, as a noun phrase */
  pressures: Record<string, string>;
  /** world-type words, keyed by the id the facts resolve */
  worldTypes: Record<string, string>;
  /** hook lines for a system whose facts fit no family */
  hookFallback: string[];
}

/** A setting's overrides over the shared core; the core fills every group it leaves out. */
export type DossierOverrides = {
  slots?: Partial<Record<DossierSlot, string[]>>;
  hooks?: Record<string, string[]>;
  hookLabels?: Record<string, string>;
  pressures?: Record<string, string>;
  worldTypes?: Record<string, string>;
  hookFallback?: string[];
};

export const CORE_DOSSIER: DossierTables = {
  slots: {
    place: [
      "The {starClass}-class {starName} at {system} is a {worldType} of {population} people with {techBand}, holding {facilities} in the {sector}.",
      "{system} turns around a {starClass} {starName}: a {worldType} of {population} with {techBand}, its {facilities} the only lights in the {sector}.",
      "A {starClass} {starName} lights {system}, a {worldType} of {population} with {techBand} and {facilities} to its name."
    ],
    people: [
      "Its people are the {people}, who hold {values}.",
      "The {people} made this place, and they hold {values}.",
      "{people} crew its docks and streets, and they hold {values}."
    ],
    power: [
      "{empire} holds the system{seat}; its creed is the {creed}.",
      "The {empire} rules here{seat}, and the {creed} keeps the peace.",
      "{empire} claims {system}{seat}; the {creed} has the people's ear."
    ],
    pressure: [
      "The pressure here is {pressure}. {good} is its living, and {lanes} {laneWord} reach it.",
      "Its trouble is {pressure}; {lanes} {laneWord} touch the system, and {good} pays its way.",
      "What presses on {system} is {pressure}. {lanes} {laneWord} run through it, and {good} is what it sells."
    ]
  },
  hooks: {
    border: [
      "Two empires meet at {system}, and neither trusts the other's patrols.",
      "The border runs through {system}; every hull that stops is searched twice.",
      "A frontier watch keeps {system}, and the next war will start here or nowhere."
    ],
    deposits: [
      "{good} lies thick at {system}, and the {empire} cannot keep the peace around it.",
      "The deposits at {system} would make a rich world; its rulers cannot hold them.",
      "Every faction wants {system}'s {good}, and none of them can guarantee the mines."
    ],
    anomaly: [
      "{anomaly} hangs within reach of {system}, and the lanes bend around it.",
      "Ships at {system} report {anomaly} on the edge of sensor range.",
      "{anomaly} is close enough to {system} that every captain plots around it."
    ],
    independent: [
      "{system} answers to no empire, and the {neighborEmpire} is a day's flight away.",
      "Independent {system} sits beside the {neighborEmpire}, and both pretend the other is not there.",
      "No flag flies at {system}; the {neighborEmpire} next door would like to change that."
    ],
    deadEnd: [
      "One lane reaches {system}, and whoever holds it holds the system.",
      "{system} is the end of the line: a single lane, and no way around.",
      "The lane to {system} has no branch, and its people know it."
    ],
    junction: [
      "{lanes} lanes meet at {system}, and every one of them carries a tariff.",
      "{system} is a junction; the {empire} taxes what it cannot guard.",
      "All roads in the {sector} cross at {system}, and all of them are watched."
    ],
    shipyard: [
      "{system} builds hulls but has no bastion to shield them.",
      "The shipyards at {system} are busy, and the system's defenses are not.",
      "A shipyard without a bastion: {system} can build a fleet and cannot protect one."
    ],
    creed: [
      "The {creed} at {system} does not answer to the {empire}.",
      "{system}'s {creed} preaches against the {empire}, and the congregation listens.",
      "The {creed} holds {system} more firmly than the {empire} does."
    ],
    lowTech: [
      "{system} works old tools while its neighbours fly; the gap is a wound.",
      "The {empire} rules {system}, but its people live a century behind the next system.",
      "Low technology, high pride: {system} watches its neighbours' drives cross the sky."
    ],
    province: [
      "The {sector} is newly claimed, and {system} is the claim's thin edge.",
      "{system} was folded into the {sector} only lately; the old loyalties remain.",
      "A new province needs a garrison, and {system} has not got one."
    ]
  },
  hookLabels: {
    border: "Border",
    deposits: "Rich deposits",
    anomaly: "Anomaly",
    independent: "Independent",
    deadEnd: "Dead end",
    junction: "Junction",
    shipyard: "Shipyard",
    creed: "Creed at odds",
    lowTech: "Low tech",
    province: "New claim",
    fallback: "Quiet"
  },
  pressures: {
    border: "a contested frontier",
    deposits: "wealth without order",
    anomaly: "a phenomenon at the edge of sensor range",
    independent: "independence under a larger power's eye",
    deadEnd: "isolation at the end of a lane",
    junction: "traffic that every power wants to tax",
    shipyard: "a fleet industry without a shield",
    creed: "a faith at odds with its rulers",
    lowTech: "a widening technology gap",
    province: "a claim newer than its loyalties",
    fallback: "a quiet system with time on its hands"
  },
  worldTypes: {
    advanced: "advanced world",
    agricultural: "agrarian world",
    capital: "capital world",
    frontier: "frontier world",
    industrial: "industrial world",
    mining: "mining world",
    settled: "settled world",
    subject: "subject world",
    trade: "trade world",
    wilderness: "wild world"
  },
  hookFallback: [
    "Nothing here is decided yet: {system} waits for a reason to matter.",
    "{system} keeps its own counsel, and the chart has not caught up.",
    "A quiet system in a loud sector; {system} has time, and not much else."
  ]
};
