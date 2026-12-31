export default function Button({
  variant = 'primary',
  type = 'button',
  className = '',
  children,
  ...props
}) {
  const variantClass = variant === 'secondary'
    ? 'button button--secondary'
    : variant === 'ghost'
      ? 'text-button'
      : 'button'

  return (
    <button type={type} className={`${variantClass} ${className}`.trim()} {...props}>
      {children}
    </button>
  )
}
