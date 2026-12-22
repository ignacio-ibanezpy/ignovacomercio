import { errorClass, hintClass, labelClass } from './formStyles'

export default function Field({ label, htmlFor, error, hint, required = false, className = '', children }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className={labelClass}>
        {label}
        {required ? (
          <span aria-hidden="true" className="ml-0.5 text-red-500">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p className={errorClass} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className={hintClass}>{hint}</p>
      ) : null}
    </div>
  )
}
