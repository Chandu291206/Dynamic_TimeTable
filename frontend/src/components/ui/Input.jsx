export default function Input({ id, label, error, className = '', ...props }) {
  return (
    <div className="form-group">
      {label && <label htmlFor={id} className="field-label">{label}</label>}
      <input id={id} className={`text-input ${className}`.trim()} {...props} />
      {error && <p className="field-error">{error}</p>}
    </div>
  )
}
