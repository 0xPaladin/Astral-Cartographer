// The splash overlay shown while a map is being generated
import { select } from "d3";

const fade = (id: string, opacity: number, duration: number) =>
  select(`#${id}`).transition().duration(duration).style("opacity", String(opacity));

export function showLoading(duration = 200): void {
  fade("loading", 1, duration);
  fade("optionsContainer", 0, 100);
  fade("tooltip", 0, 200);
}

export function hideLoading(duration = 3000): void {
  fade("loading", 0, duration);
  fade("optionsContainer", 1, Math.min(duration, 2000));
  fade("tooltip", 1, duration);
}
