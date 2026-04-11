import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { TrendingUp } from "lucide-react"
import { useState } from "react"

import { ProgressService } from "@/client"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export const Route = createFileRoute("/_layout/progress")({
  component: ProgressPage,
  head: () => ({ meta: [{ title: "Progress - Rock Climber" }] }),
})

function ProgressPage() {
  const [discipline, setDiscipline] = useState<"bouldering" | "sport">("bouldering")

  const { data: summary } = useQuery({
    queryKey: ["progress-summary"],
    queryFn: () => ProgressService.readProgressSummary(),
  })

  const { data: pyramid } = useQuery({
    queryKey: ["grade-pyramid", discipline],
    queryFn: () => ProgressService.readGradePyramid({ discipline, days: 90 }),
  })

  const pyramidData = (pyramid as Array<{ grade: number | string; count: number }>) ?? []
  const maxCount = Math.max(...pyramidData.map((d) => d.count), 1)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Progress</h1>
        <p className="text-muted-foreground">Track your climbing improvement over time</p>
      </div>

      {/* Summary stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Sessions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{summary?.total_sessions ?? "—"}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Routes Sent</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{summary?.total_routes_sent ?? "—"}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Max Boulder Grade</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {summary?.max_boulder_grade_v !== null && summary?.max_boulder_grade_v !== undefined
                ? `V${summary.max_boulder_grade_v}`
                : "—"}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Grade Pyramid */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Grade Pyramid (last 90 days)
            </CardTitle>
            <div className="flex gap-2">
              <Button
                variant={discipline === "bouldering" ? "default" : "outline"}
                size="sm"
                onClick={() => setDiscipline("bouldering")}
              >
                Bouldering
              </Button>
              <Button
                variant={discipline === "sport" ? "default" : "outline"}
                size="sm"
                onClick={() => setDiscipline("sport")}
              >
                Sport
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {pyramidData.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">
              No completed {discipline} routes logged in the last 90 days.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {[...pyramidData].reverse().map((d) => (
                <div key={String(d.grade)} className="flex items-center gap-3">
                  <span className="text-sm font-mono w-12 text-right shrink-0">
                    {discipline === "bouldering" ? `V${d.grade}` : d.grade}
                  </span>
                  <div className="flex-1 bg-muted rounded-full h-6 overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full flex items-center justify-end pr-2 transition-all duration-500"
                      style={{ width: `${(d.count / maxCount) * 100}%` }}
                    >
                      <span className="text-xs text-primary-foreground font-medium">
                        {d.count}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
