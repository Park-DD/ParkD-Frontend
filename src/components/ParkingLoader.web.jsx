import './ParkingLoader.web.css';

export default function ParkingLoader({ label, compact = false }) {
  return <div className={compact ? 'parking-loader compact' : 'parking-loader'} role="status">
    <svg width="200" height="84" viewBox="0 0 200 84" aria-hidden="true">
      <path fill="#e3edff" d="M22 66V43h18V28h14v16h14V14h21v23h12V24h18v21h18V32h14v34Z" />
      <path stroke="#9db6dc" strokeWidth="3" strokeLinecap="round" d="M9 66h182M171 66V36" />
      <rect x="156" y="7" width="30" height="30" rx="7" fill="currentColor" />
      <path stroke="white" strokeWidth="3.5" strokeLinecap="round" fill="none" d="M167 29V15h6a4 4 0 0 1 0 8h-6" />
      <g className="parking-loader-car">
        <path fill="currentColor" d="M4 57V45q0-5 5-6l9-10q3-3 8-3h17q5 0 9 4l9 10 12 3q5 1 5 7v7q0 3-4 3H8q-4 0-4-3Z" />
        <path fill="#d6f1ff" d="M15 40l9-10h10v10Zm23 0V30h8l10 10Z" />
        <path stroke="#fff2b7" strokeWidth="4" strokeLinecap="round" d="M71 49h4" />
        <path stroke="#ff967b" strokeWidth="4" strokeLinecap="round" d="M6 46h3" />
        {[20, 61].map(x => <circle key={x} cx={x} cy="58" r="5.5" fill="white" stroke="#122545" strokeWidth="5" />)}
      </g>
    </svg>
    <span>{label}</span>
  </div>;
}
