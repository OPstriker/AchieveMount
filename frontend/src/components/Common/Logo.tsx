import { Link } from "@tanstack/react-router"

import { cn } from "@/lib/utils"

interface LogoProps {
  variant?: "full" | "icon" | "responsive"
  className?: string
  asLink?: boolean
}

export function Logo({
  variant = "full",
  className,
  asLink = true,
}: LogoProps) {
  const iconMark = (
    <span
      className={cn(
        "flex items-center justify-center rounded-lg bg-primary text-primary-foreground font-black text-sm leading-none select-none",
        "size-8",
        className,
      )}
    >
      AM
    </span>
  )

  const wordMark = (
    <span className={cn("font-black tracking-tight text-lg leading-none select-none", className)}>
      <span className="text-primary">Achieve</span>
      <span className="text-accent">Mount</span>
    </span>
  )

  const content =
    variant === "responsive" ? (
      <>
        <span className="group-data-[collapsible=icon]:hidden">{wordMark}</span>
        <span className="hidden group-data-[collapsible=icon]:flex">{iconMark}</span>
      </>
    ) : variant === "icon" ? (
      iconMark
    ) : (
      wordMark
    )

  if (!asLink) {
    return content
  }

  return <Link to="/">{content}</Link>
}
