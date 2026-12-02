export type PointmapRouteStatus = "open" | "hidden" | "locked";

export type PointmapDifficulty = "trivial" | "easy" | "moderate" | "hard" | "extreme";

export type PointmapTimeUnit = "min" | "hour" | "watch" | "day";

export interface PointmapNode {
  i: number;
  name: string;
  x: number;
  y: number;
  icon?: string;
  color?: string;
  tags?: string[];
  hidden?: boolean;
  visited?: boolean;
  note?: string;
  pointmap?: Pointmap;
}

export interface PointmapRoute {
  i: number;
  from: number;
  to: number;
  directed?: boolean;
  status: PointmapRouteStatus;
  difficulty?: PointmapDifficulty;
  difficultyNote?: string;
  time?: number;
  timeUnit?: PointmapTimeUnit;
  curve?: number;
  name?: string;
  note?: string;
}

export interface Pointmap {
  title?: string;
  timeUnit: PointmapTimeUnit;
  nodes: PointmapNode[];
  routes: PointmapRoute[];
}
