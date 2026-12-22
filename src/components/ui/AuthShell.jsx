import Brand from './Brand'

export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
  maxWidth = 'max-w-md',
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-10 sm:px-6">
      <div className={`w-full ${maxWidth}`}>
        <div className="mb-8 flex justify-center">
          <Brand />
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-balance text-slate-900 sm:text-3xl">
            {title}
          </h1>
          {subtitle ? <p className="mt-2 text-sm leading-6 text-slate-600">{subtitle}</p> : null}
          <div className="mt-6">{children}</div>
        </div>
        {footer ? <div className="mt-6 text-center text-sm text-slate-600">{footer}</div> : null}
      </div>
    </main>
  )
}
