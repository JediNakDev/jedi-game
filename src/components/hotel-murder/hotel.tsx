/** A little cut-paper hotel. The same skyline sits behind the host's clock. */
export function Hotel({ className, day }: { className?: string; day?: boolean }) {
  const sky = "var(--hotel-night)";
  const light = "var(--hotel-brass)";
  const wall = "var(--hotel-rose)";
  const dusk = "var(--hotel-dusk)";
  const paper = "var(--hotel-paper)";
  return (
    <svg viewBox="0 0 420 270" aria-hidden className={className}>
      {day ? (
        <g stroke={light} strokeWidth="4">
          <circle cx="334" cy="61" r="26" fill={light} />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} transform={`rotate(${i * 30} 334 61)`} d="M334 27v-9" />
          ))}
        </g>
      ) : (
        <>
          <circle cx="324" cy="66" r="41" fill={paper} />
          <circle cx="309" cy="54" r="36" fill={sky} />
          {[
            [52, 64],
            [265, 35],
            [106, 103],
            [154, 30],
            [374, 133],
            [335, 122],
            [80, 25],
            [29, 149],
          ].map(([x, y]) => (
            <path key={x} transform={`translate(${x},${y})`} d="M0-5 1 0 5 1 1 2 0 7-1 2-5 1-1 0Z" fill={light} />
          ))}
        </>
      )}
      <path
        fill={dusk}
        opacity=".48"
        d="M0 270v-70h21v-29h30v41h28v-70h33v128h190V164h43v49h17v-30h33v30h25v57Z"
      />
      <path stroke={light} strokeWidth="3" d="M210 73V17m-15 55V36m30 36V36" />
      <path fill={wall} d="M67 270V128h55V99h26V67h29V49h66v18h29v32h26v29h55v142Z" />
      <path fill={sky} opacity=".35" d="M67 128h80v142H67zm206 0h80v142h-80z" />
      <path stroke={light} strokeWidth="5" fill="none" d="M60 131h87m126 0h87M142 69h136m-103-18h70M61 250h298" />
      <path fill={sky} stroke={light} strokeWidth="3" d="M136 79h148v33H136z" />
      <text x="214" y="103" fill={paper} fontSize="22" letterSpacing="6" fontWeight="800" textAnchor="middle">
        HOTEL
      </text>
      {Array.from({ length: 21 }, (_, i) => {
        const x = [81, 114, 165, 198, 231, 287, 320][i % 7];
        const y = 146 + Math.floor(i / 7) * 34 - (x > 120 && x < 280 ? 20 : 0);
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path fill={sky} d="M0 24V0h22v24Z" />
            {i % 5 !== 0 && i % 7 !== 1 && <path fill={light} d="M3 3h7v18H3zm9 0h7v18h-7z" />}
            <path stroke={paper} strokeWidth="2" d="M-2 24h26" />
          </g>
        );
      })}
      <path fill={sky} d="M166 270v-43h88v43Z" />
      <path fill={light} d="M185 270v-38h23v38Zm27 0v-38h23v38Z" />
      <path fill={paper} d="M157 217h106l14 15H143Z" />
      <path fill={wall} d="M170 217h14l-6 15h-18Zm32 0h16l1 15h-18Zm34 0h14l10 15h-18Z" />
      <path stroke={sky} strokeWidth="5" d="M47 270v-54m326 54v-54" />
      <circle cx="47" cy="213" r="8" fill={light} />
      <circle cx="373" cy="213" r="8" fill={light} />
    </svg>
  );
}
