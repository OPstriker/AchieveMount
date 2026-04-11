import { Appearance } from "@/components/Common/Appearance"
import { Footer } from "./Footer"

interface AuthLayoutProps {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div
        className="relative hidden lg:flex lg:flex-col lg:items-center lg:justify-center gap-6"
        style={{ background: 'linear-gradient(160deg, oklch(0.23 0.08 255) 0%, oklch(0.40 0.14 255) 55%, oklch(0.60 0.18 46) 100%)' }}
      >
        <span className="font-black tracking-tight text-4xl leading-none select-none text-white">
          Achieve<span className="text-orange-300">Mount</span>
        </span>
        <p className="text-white/70 text-sm font-medium tracking-wide uppercase">Track. Climb. Improve.</p>
      </div>
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex justify-end">
          <Appearance />
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs">{children}</div>
        </div>
        <Footer />
      </div>
    </div>
  )
}
