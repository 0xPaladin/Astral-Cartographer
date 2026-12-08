import type { Battalion } from "@/model/political/battle/battle";
import type { Battlefield } from "@/model/political/battle/battlefield";

const STAR_COUNT = 220;
const STAR_COLORS = ["#ffffff", "#c7d7ff", "#ffe6c7"];

/** A small deterministic generator: the same field seed draws the same stars. */
const random = (seed: number): (() => number) => {
  let state = seed || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
};

class BattleSpaceRenderer {
  /** Stars and a faint dust band under the ships; drawn once per field. */
  getBackdropMarkup(field: Battlefield): string {
    const roll = random(field.seed ?? 0);
    const stars: string[] = [];
    for (let i = 0; i < STAR_COUNT; i++) {
      const x = roll() * field.width;
      const y = roll() * field.height;
      const radius = 0.15 + roll() * 0.9;
      const color = STAR_COLORS[Math.floor(roll() * STAR_COLORS.length)] ?? "#fff";
      const opacity = 0.35 + roll() * 0.65;
      stars.push(
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius.toFixed(2)}" fill="${color}" opacity="${opacity.toFixed(2)}"/>`
      );
    }
    const band = `<ellipse cx="${(field.width * 0.58).toFixed(1)}" cy="${(field.height * 0.42).toFixed(1)}" rx="${(field.width * 0.46).toFixed(1)}" ry="${(field.height * 0.16).toFixed(1)}" fill="#2a3c66" opacity="0.16" transform="rotate(-16 ${(field.width * 0.58).toFixed(1)} ${(field.height * 0.42).toFixed(1)})"/>`;
    return `<g class="battleStars" pointer-events="none">${band}${stars.join("")}</g>`;
  }

  /** A dart-shaped hull instead of a land battalion's block. */
  getHullMarkup({ width, depth }: Battalion, fill: string, dark: string): string {
    const half = depth / 2;
    const side = width / 2;
    const notch = depth * 0.12;
    return `<path class="battleHull" d="M${-half} ${-side}L${half} 0L${-half} ${side}L${-half + notch} 0Z" fill="${fill}" stroke="${dark}"/>`;
  }

  /** A bow stripe, so a ship reads as pointing the way it faces. */
  getBowMarkup({ width, depth }: Battalion, dark: string): string {
    const half = depth / 2;
    const side = width / 2;
    return `<path class="battleBow" d="M${half * 0.25} ${-side * 0.42}L${half} 0L${half * 0.25} ${side * 0.42}" fill="none" stroke="${dark}" stroke-opacity="0.65"/>`;
  }

  /** A shield bubble round the hull, hidden until it takes a hit or a ship has shields. */
  getShieldMarkup({ width, depth }: Battalion, fill: string): string {
    const radius = Math.max(width, depth) * 0.72;
    return `<circle class="battleShield" r="${radius.toFixed(1)}" fill="${fill}" fill-opacity="0.06" stroke="${fill}" stroke-opacity="0" display="none" pointer-events="none"/>`;
  }

  /** A heat bar under the hull, drawn only while a missile ship is warm. */
  getHeatMarkup({ width, depth }: Battalion): string {
    const height = Math.max(width * 0.1, 1);
    const span = depth * 0.8;
    return `<g class="battleHeat" display="none" pointer-events="none">
      <rect class="battleHeatBack" x="${(-span / 2).toFixed(1)}" y="${(width / 2 + height).toFixed(1)}" width="${span.toFixed(1)}" height="${height.toFixed(1)}" fill="#000" fill-opacity="0.35"/>
      <rect class="battleHeatFill" x="${(-span / 2).toFixed(1)}" y="${(width / 2 + height).toFixed(1)}" width="0" height="${height.toFixed(1)}" fill="#e67e22"/>
    </g>`;
  }
}

export const BattleSpaceView = new BattleSpaceRenderer();
