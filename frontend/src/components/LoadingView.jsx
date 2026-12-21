import { ClipLoader } from 'react-spinners'

export default function LoadingView({ message = 'Loading…' }) {
  return (
    <div className="center-state">
      <ClipLoader color="#1d4ed8" size={34} />
      <p className="center-state-text">{message}</p>
    </div>
  )
}
