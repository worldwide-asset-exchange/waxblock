import { percent } from "./market";

export default function Change({ value }: { value: number | null }) {
  return (
    <span
      className={
        value > 0 ? "token-gain" : value < 0 ? "token-loss" : undefined
      }
    >
      {value > 0 ? "+" : ""}
      {percent(value)}
    </span>
  );
}
