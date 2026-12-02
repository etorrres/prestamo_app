import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Check, Loader2, LockKeyhole, ShieldCheck, WalletCards } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { validateEmail } from '../utils/validators'

function getAuthErrorMessage(error, mode) {
  const messages = {
    email_not_confirmed: 'Debes confirmar tu correo antes de iniciar sesión.',
    invalid_credentials: 'El correo o la contraseña no son correctos.',
    over_email_send_rate_limit: 'Se enviaron demasiados correos. Espera unos minutos e intenta nuevamente.',
    signup_disabled: 'El registro de nuevos usuarios está deshabilitado en Supabase.',
    user_already_exists: 'Ya existe una cuenta con este correo. Intenta iniciar sesión.',
    weak_password: 'La contraseña no cumple los requisitos de seguridad.',
  }

  return messages[error?.code] ||
    (mode === 'register'
      ? 'No fue posible crear la cuenta. Intenta nuevamente.'
      : 'No fue posible iniciar sesión. Revisa tus datos e intenta nuevamente.')
}

export default function Login() {
  const { hasSupabaseConfig, loading, session, supabase } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [mode, setMode] = useState('login')
  const [message, setMessage] = useState(null)
  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
  } = useForm({ defaultValues: { email: '', password: '' } })

  if (!loading && session) {
    return <Navigate replace to={location.state?.from?.pathname || '/'} />
  }

  async function onSubmit(values) {
    setMessage(null)
    if (!hasSupabaseConfig || !supabase) {
      setMessage({ text: 'Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para continuar.', type: 'error' })
      return
    }
    const email = values.email.trim()

    const action =
      mode === 'register'
        ? supabase.auth.signUp({
            email,
            password: values.password,
          })
        : supabase.auth.signInWithPassword({
            email,
            password: values.password,
          })

    const { data, error } = await action
    if (error) {
      setMessage({ text: getAuthErrorMessage(error, mode), type: 'error' })
      return
    }

    if (mode === 'register' && data.user?.identities?.length === 0) {
      setMessage({ text: 'Ya existe una cuenta con este correo. Intenta iniciar sesión o recupera tu contraseña.', type: 'error' })
      return
    }

    if (mode === 'register' && !data.session) {
      setMessage({
        text: `Cuenta creada. Revisa el mensaje enviado a ${email} y confirma tu correo antes de iniciar sesión.`,
        type: 'success',
      })
      return
    }

    navigate(location.state?.from?.pathname || '/', { replace: true })
  }

  return (
    <main className="login-page grid min-h-svh place-items-center px-4 py-6 sm:px-6">
      <div className="login-shell grid w-full max-w-5xl overflow-hidden lg:grid-cols-[1.05fr_0.95fr]">
        <section className="login-story hidden flex-col justify-between p-10 lg:flex">
          <div className="flex items-center gap-3">
            <span className="brand-mark brand-mark-inverse"><ShieldCheck className="h-5 w-5" /></span>
            <div>
              <p className="text-sm font-bold text-white">Préstamos Keydi</p>
              <p className="mt-0.5 text-xs text-slate-400">Control de cartera personal</p>
            </div>
          </div>

          <div className="my-14">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Cartera bajo control</p>
            <h1 className="mt-4 max-w-md text-[40px] font-bold leading-[1.08] tracking-[-0.035em] text-white">
              Cada cuota clara. Cada cobro a tiempo.
            </h1>
            <p className="mt-5 max-w-md text-sm leading-7 text-slate-300">
              Administra préstamos, vencimientos, pagos y documentos desde una operación simple y trazable.
            </p>

            <div className="mt-8 grid gap-3">
              {['Seguimiento diario de vencimientos', 'Contratos y pagarés integrados', 'Comprobantes listos para WhatsApp'].map((item) => (
                <div className="flex items-center gap-3 text-sm text-slate-200" key={item}>
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-400/10 text-emerald-400"><Check className="h-3.5 w-3.5" /></span>
                  {item}
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-white/10 pt-6">
            <WalletCards className="h-5 w-5 text-emerald-400" />
            <p className="text-xs leading-5 text-slate-400">Información financiera disponible únicamente durante tu sesión.</p>
          </div>
        </section>

        <section className="flex items-center bg-white p-5 dark:bg-slate-950 sm:p-10 lg:p-12">
          <div className="mx-auto w-full max-w-sm">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <span className="brand-mark"><ShieldCheck className="h-5 w-5" /></span>
              <div>
                <p className="text-sm font-bold text-slate-950 dark:text-white">Préstamos Keydi</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Control de cartera</p>
              </div>
            </div>

            <div className="mb-7">
              <span className="mb-5 grid h-11 w-11 place-items-center rounded-[14px] bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                <LockKeyhole className="h-5 w-5" />
              </span>
              <p className="eyebrow">Acceso privado</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                {mode === 'register' ? 'Crea tu cuenta' : 'Bienvenido de nuevo'}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                {mode === 'register' ? 'Configura un acceso seguro para comenzar.' : 'Ingresa para continuar con tu jornada de cobros.'}
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="space-y-4">
                <label className="block">
                  <span className="field-label">Correo</span>
                  <input
                    autoComplete="email"
                    className="field-input"
                    inputMode="email"
                    placeholder="nombre@correo.com"
                    type="text"
                    {...register('email', {
                      required: 'El correo es obligatorio.',
                      validate: validateEmail,
                    })}
                  />
                  {errors.email ? <p className="field-error">{errors.email.message}</p> : null}
                </label>

                <label className="block">
                  <span className="field-label">Contraseña</span>
                  <input
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    className="field-input"
                    placeholder="Mínimo 6 caracteres"
                    type="password"
                    {...register('password', {
                      minLength: { message: 'Usa al menos 6 caracteres.', value: 6 },
                      required: 'La contraseña es obligatoria.',
                    })}
                  />
                  {errors.password ? <p className="field-error">{errors.password.message}</p> : null}
                </label>
              </div>

              {message ? (
                <p
                  className={`mt-4 rounded-xl border px-3 py-2.5 text-sm ${
                    message.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200'
                      : 'border-red-200 bg-red-50 text-red-800 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200'
                  }`}
                  role={message.type === 'error' ? 'alert' : 'status'}
                >
                  {message.text}
                </p>
              ) : null}

              <button className="btn-primary mt-6 w-full" disabled={isSubmitting || loading} type="submit">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {mode === 'register' ? 'Crear cuenta' : 'Entrar a mi cartera'}
              </button>

              <button
                className="mt-5 min-h-10 w-full text-sm font-semibold text-emerald-700 transition-colors hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:text-emerald-300"
                onClick={() => {
                  setMessage(null)
                  setMode((current) => (current === 'login' ? 'register' : 'login'))
                }}
                type="button"
              >
                {mode === 'register' ? 'Ya tengo una cuenta' : 'Crear una cuenta nueva'}
              </button>
            </form>
          </div>
        </section>
      </div>
    </main>
  )
}
