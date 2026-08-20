export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="学籍档案"
    >
      <rect width="48" height="48" rx="10" fill="url(#logoGradient)" />
      <path
        d="M24 10L38 17.5V30.5L24 38L10 30.5V17.5L24 10Z"
        stroke="white"
        strokeWidth="2.5"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d="M24 18L31 21.5V27.5L24 31L17 27.5V21.5L24 18Z"
        fill="white"
        fillOpacity="0.25"
      />
      <path
        d="M24 18V31"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M31 21.5L24 25L17 21.5"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="logoGradient" x1="0" y1="0" x2="48" y2="48">
          <stop stopColor="#3d9a82" />
          <stop offset="1" stopColor="#5c6bc0" />
        </linearGradient>
      </defs>
    </svg>
  )
}

export function LogoWithText({ size = 32 }: { size?: number }) {
  return (
    <div className="logo-with-text">
      <Logo size={size} />
      <span className="logo-text">学籍档案</span>
    </div>
  )
}
