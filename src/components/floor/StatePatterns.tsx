/**
 * Starved and blocked share a color, so a pattern tells them apart:
 * dots for starved (little left), diagonal lines for blocked (packed tight).
 */
export function StatePatterns({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={`${id}-starved`} width="6" height="6" patternUnits="userSpaceOnUse">
        <circle cx="3" cy="3" r="1.25" className="fill-on-waiting" />
      </pattern>
      <pattern
        id={`${id}-blocked`}
        width="5"
        height="5"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="1.75" height="5" className="fill-on-waiting" />
      </pattern>
    </defs>
  )
}
