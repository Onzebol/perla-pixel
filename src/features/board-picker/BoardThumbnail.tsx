import type { BoardConfig } from '../../domain/boards';

interface BoardThumbnailProps {
  readonly kind: BoardConfig['kind'];
}

export function BoardThumbnail({ kind }: BoardThumbnailProps) {
  switch (kind) {
    case 'square-small':
    case 'square-medium':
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

    case 'flower':
      return (
        <svg viewBox="0 0 48 48" className="board-thumb" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const angle = -Math.PI / 2 + (2 * Math.PI * i) / 7;
            return (
              <circle
                key={i}
                cx={24 + Math.cos(angle) * 11.5}
                cy={24 + Math.sin(angle) * 11.5}
                r="6.2"
                fill="#FDF2F8"
                stroke="#DB2777"
                strokeWidth="1.8"
              />
            );
          })}
          <circle cx="24" cy="24" r="8.5" fill="#FDF2F8" />
          <circle cx="24" cy="24" r="3" fill="#DB2777" opacity="0.65" />
        </svg>
      );

    case 'cat':
      return (
        <svg viewBox="0 0 48 48" className="board-thumb" aria-hidden="true">
          <path
            d="M20 10l4.5 5.5h6L35 10l2.2 10.2c1.2 1.8 1.8 4 1.6 6.4-.3 4.8-1.5 9.8-3.8 12.6-2 1.4-5.4 1.8-9.2 1.8-3.2 0-6.2-.5-8.4-1.6-3.8-1.9-7.4-5.4-8.4-10.2-.8-4 .4-8.2 3.2-9.2 2-.7 3.6.8 3.2 3.2-.4 2.6.8 5 3.4 6.2-.6-3.2-.4-6.8.6-9.4L20 10Z"
            fill="#F5F3FF"
            stroke="#7C3AED"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="25.5" cy="21" r="1.5" fill="#7C3AED" opacity="0.7" />
          <circle cx="31.5" cy="21" r="1.5" fill="#7C3AED" opacity="0.7" />
        </svg>
      );

    case 'bunny':
      return (
        <svg viewBox="0 0 48 48" className="board-thumb" aria-hidden="true">
          <path
            d="M22 7c2.2 0 3.2 4 2.2 8.2 3-1.6 6.4-2.2 7.2-.4.8 1.8-1.4 5-5.2 6.8 5.2 2.4 8.5 7.4 8.5 12.2 2.2.2 3.6 1.6 3.6 3.2 0 2-1.8 3.2-4.2 3h-1.8l1.2 3.2H15.5c-1.4 0-1.6-2.8 1.2-3.4l2.8-.6c-.8-1.8-.4-4.2.8-5.6-3.2 0-5.2-1.2-5.2-2.6 0-1.4 1.8-2.2 3.4-2.2-2.4-.8-3.8-2-3.4-3.4.4-1.4 2.6-2 4.8-1.6-2.8-2-5.2-4.8-5.2-6.6 0-1.6 2-2.8 4.4-4C20 10.6 20 7 22 7Z"
            fill="#F0FDFA"
            stroke="#0F766E"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="23" cy="22" r="1.7" fill="#0F766E" opacity="0.7" />
        </svg>
      );

    case 'pony':
      return (
        <svg viewBox="0 0 48 48" className="board-thumb" aria-hidden="true">
          <path
            d="M32 7c2.2 1.6 4 4.2 4.4 6.6l4.6 3c1 .7.6 3-1 4.4-1.2 1-3.2.8-4.8-.2-.6 3.4-.6 6.6.2 9.4l4.6 10.4c.5 1.1-.8 2.4-2.4 2.2l-4.2-6.8-3.4 2.2c-2 .8-4.2-.8-3.6-3.4l1.2-3.8c-3.4-.4-7-.2-9.6.8l5.6 8.2c.8 1.2-.6 2.8-2.2 2.4l-7.2-8.2-3.4 7.8c-.6 1.4-2.6 1.4-3.4.2-.6-.9.2-2.6 1.6-4.2l2.6-6.2c-1.8-1.4-2.8-4.2-2.4-7.4-1.8 3.2-3.8 4.4-5.4 3.4-1.4-.9-.8-3.8.8-6.8 1.8-3.6 5.2-6.4 9.6-6.2 3.8-.6 7.4-.2 9.6.6 1.8-4.2 4.6-8.4 8.2-8.4Z"
            fill="#FFF7ED"
            stroke="#EA580C"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="34" cy="15.5" r="1.6" fill="#EA580C" opacity="0.7" />
        </svg>
      );
  }
}
