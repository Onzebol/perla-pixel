import type { BoardConfig } from '../../domain/boards';

interface BoardThumbnailProps {
  readonly kind: BoardConfig['kind'];
}

export function BoardThumbnail({ kind }: BoardThumbnailProps) {
  switch (kind) {
    case 'square-small':
    case 'square-large':
    case 'square-custom':
      return (
        <svg viewBox="0 0 48 48" className="board-thumb" aria-hidden="true">
          <rect
            x="7"
            y="7"
            width="34"
            height="34"
            rx="4"
            fill="#F8FAFC"
            stroke="#94A3B8"
            strokeWidth="2"
          />
          {[14, 24, 34].map((y) =>
            [14, 24, 34].map((x) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill="#0F766E" opacity="0.65" />
            )),
          )}
        </svg>
      );

    case 'square-multi':
      return (
        <svg viewBox="0 0 48 48" className="board-thumb" aria-hidden="true">
          <rect
            x="5"
            y="9"
            width="38"
            height="30"
            rx="3"
            fill="#F8FAFC"
            stroke="#94A3B8"
            strokeWidth="2"
          />
          <line
            x1="24"
            y1="9"
            x2="24"
            y2="39"
            stroke="#0F766E"
            strokeWidth="1.8"
            strokeDasharray="3 2"
          />
          <line
            x1="5"
            y1="24"
            x2="43"
            y2="24"
            stroke="#0F766E"
            strokeWidth="1.8"
            strokeDasharray="3 2"
          />
          {[14, 34].map((x) =>
            [16, 32].map((y) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="2.1" fill="#0F766E" opacity="0.6" />
            )),
          )}
        </svg>
      );

    case 'hex-small':
    case 'hex-medium':
    case 'hex-large':
      return (
        <svg viewBox="0 0 48 48" className="board-thumb" aria-hidden="true">
          <polygon
            points="42,24 33,39.5 15,39.5 6,24 15,8.5 33,8.5"
            fill="#F8FAFC"
            stroke="#94A3B8"
            strokeWidth="2"
          />
          <circle cx="24" cy="24" r="2.4" fill="#0F766E" opacity="0.7" />
          <circle cx="17" cy="24" r="2" fill="#0F766E" opacity="0.55" />
          <circle cx="31" cy="24" r="2" fill="#0F766E" opacity="0.55" />
          <circle cx="20.5" cy="18" r="2" fill="#0F766E" opacity="0.55" />
          <circle cx="27.5" cy="18" r="2" fill="#0F766E" opacity="0.55" />
          <circle cx="20.5" cy="30" r="2" fill="#0F766E" opacity="0.55" />
          <circle cx="27.5" cy="30" r="2" fill="#0F766E" opacity="0.55" />
        </svg>
      );

    case 'circle-small':
    case 'circle-large':
      return (
        <svg viewBox="0 0 48 48" className="board-thumb" aria-hidden="true">
          <circle cx="24" cy="24" r="18" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="2" />
          <circle
            cx="24"
            cy="24"
            r="11"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="1.2"
            strokeDasharray="2 3"
          />
          <circle cx="24" cy="24" r="2.3" fill="#0F766E" opacity="0.75" />
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={deg}
                cx={24 + Math.cos(rad) * 11}
                cy={24 + Math.sin(rad) * 11}
                r="2"
                fill="#0F766E"
                opacity="0.55"
              />
            );
          })}
        </svg>
      );

    case 'heart-small':
    case 'heart-large':
      return (
        <svg viewBox="0 0 48 48" className="board-thumb" aria-hidden="true">
          <path
            d="M24 40s-15-9.2-15-20.2C9 13.6 13.5 9.5 18.4 9.5c2.9 0 5.1 1.6 5.6 3.5.5-1.9 2.7-3.5 5.6-3.5 4.9 0 9.4 4.1 9.4 10.3C39 30.8 24 40 24 40Z"
            fill="#FFF1F2"
            stroke="#E11D48"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="19" cy="19" r="1.8" fill="#E11D48" opacity="0.55" />
          <circle cx="29" cy="19" r="1.8" fill="#E11D48" opacity="0.55" />
          <circle cx="24" cy="25" r="1.8" fill="#E11D48" opacity="0.55" />
        </svg>
      );

    case 'star-small':
    case 'star-large':
      return (
        <svg viewBox="0 0 48 48" className="board-thumb" aria-hidden="true">
          <polygon
            points="24,5 29.2,14.5 40,14.5 34.5,24 40,33.5 29.2,33.5 24,43 18.8,33.5 8,33.5 13.5,24 8,14.5 18.8,14.5"
            fill="#FEFCE8"
            stroke="#CA8A04"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="24" r="2.2" fill="#CA8A04" opacity="0.65" />
        </svg>
      );
  }
}
