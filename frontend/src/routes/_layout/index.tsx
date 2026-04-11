import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Activity, AlertTriangle, Brain, Mountain, TrendingUp } from "lucide-react"

import { AiService, ProgressService, SessionsService } from "@/client"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import useAuth from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout/")({
  component: Dashboard,
  head: () => ({
    meta: [{ title: "Dashboard - AchieveMount" }],
  }),
})

function StatCard({
  title,
  value,
  icon: Icon,
  description,
  iconColor = "primary",
}: {
  title: string
  value: string | number
  icon: React.ComponentType<{ className?: string }>
  description?: string
  iconColor?: "primary" | "accent"
}) {
  return (
    <Card className="card-shadow">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <div className={iconColor === "accent" ? "rounded-lg p-2 bg-accent/10" : "rounded-lg p-2 bg-primary/10"}>
          <Icon className={iconColor === "accent" ? "h-4 w-4 text-accent" : "h-4 w-4 text-primary"} />
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-bold tracking-tight">{value}</div>
        {description && (
          <p className="text-xs text-muted-foreground mt-1">{description}</p>
        )}
      </CardContent>
    </Card>
  )
}

function Dashboard() {
  const { user: currentUser } = useAuth()

  const { data: summary } = useQuery({
    queryKey: ["progress-summary"],
    queryFn: () => ProgressService.readProgressSummary(),
  })

  const { data: sessionsData } = useQuery({
    queryKey: ["sessions", { limit: 3 }],
    queryFn: () => SessionsService.readSessions({ limit: 3 }),
  })

  const { data: alertsData } = useQuery({
    queryKey: ["injury-alerts", { unacknowledged: true }],
    queryFn: () => AiService.readInjuryAlerts({ unacknowledgedOnly: true }),
  })

  const unacknowledgedAlerts = alertsData?.data ?? []

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl gradient-hero border p-6">
        <h1 className="text-3xl font-bold tracking-tight">
          Welcome back, {currentUser?.full_name || currentUser?.email}
        </h1>
        <p className="text-muted-foreground mt-1">
          Here's your climbing overview
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          title="Total Sessions"
          value={summary?.total_sessions ?? "—"}
          icon={Activity}
          description="All time"
          iconColor="primary"
        />
        <StatCard
          title="Routes Sent"
          value={summary?.total_routes_sent ?? "—"}
          icon={Mountain}
          description="Completed climbs"
          iconColor="accent"
        />
        <StatCard
          title="Max Boulder Grade"
          value={
            summary?.max_boulder_grade_v !== null &&
            summary?.max_boulder_grade_v !== undefined
              ? `V${summary.max_boulder_grade_v}`
              : "—"
          }
          icon={TrendingUp}
          description="Highest completed"
          iconColor="primary"
        />
      </div>

      {/* Unacknowledged injury alerts */}
      {unacknowledgedAlerts.length > 0 && (
        <Card className="border-yellow-500/50 bg-yellow-50 dark:bg-yellow-950/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-yellow-700 dark:text-yellow-400">
              <AlertTriangle className="h-5 w-5" />
              Injury Risk Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {unacknowledgedAlerts.slice(0, 3).map((alert) => (
              <div key={alert.id} className="flex items-start gap-2">
                <Badge
                  variant={
                    alert.severity === "critical"
                      ? "destructive"
                      : alert.severity === "warning"
                        ? "secondary"
                        : "outline"
                  }
                  className="shrink-0 mt-0.5"
                >
                  {alert.severity}
                </Badge>
                <p className="text-sm line-clamp-2">{alert.message}</p>
              </div>
            ))}
            <Button variant="link" asChild className="px-0 h-auto text-yellow-700 dark:text-yellow-400">
              <Link to="/ai">View AI Coach for details</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Recent Sessions */}
        <Card className="card-shadow">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold">Recent Sessions</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/sessions">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!sessionsData?.data?.length ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No sessions yet.{" "}
                <Link to="/sessions" className="underline">
                  Log your first climb!
                </Link>
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {sessionsData.data.map((s) => (
                  <div key={s.id} className="flex justify-between items-center text-sm py-1 border-b last:border-0">
                    <div>
                      <span className="font-medium">
                        {new Date(s.session_date).toLocaleDateString()}
                      </span>
                      {s.location && (
                        <span className="text-muted-foreground ml-2">@ {s.location}</span>
                      )}
                    </div>
                    {s.duration_minutes && (
                      <span className="text-muted-foreground">{s.duration_minutes}min</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card className="card-shadow">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button asChild className="justify-start h-11 border-l-4 border-l-transparent hover:border-l-accent hover:bg-accent/5 transition-all" variant="ghost">
              <Link to="/ai">
                <Brain className="h-4 w-4 mr-2 text-primary" />
                Plan a route with AI
              </Link>
            </Button>
            <Button asChild className="justify-start h-11 border-l-4 border-l-transparent hover:border-l-accent hover:bg-accent/5 transition-all" variant="ghost">
              <Link to="/sessions">
                <Activity className="h-4 w-4 mr-2 text-primary" />
                Log a climbing session
              </Link>
            </Button>
            <Button asChild className="justify-start h-11 border-l-4 border-l-transparent hover:border-l-accent hover:bg-accent/5 transition-all" variant="ghost">
              <Link to="/climbing-routes">
                <Mountain className="h-4 w-4 mr-2 text-primary" />
                Browse routes
              </Link>
            </Button>
            <Button asChild className="justify-start h-11 border-l-4 border-l-transparent hover:border-l-accent hover:bg-accent/5 transition-all" variant="ghost">
              <Link to="/progress">
                <TrendingUp className="h-4 w-4 mr-2 text-primary" />
                View my progress
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
