import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Activity, Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import {
  SessionsService,
  type ClimbingSessionCreate,
  type SessionAttemptCreate,
} from "@/client"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

export const Route = createFileRoute("/_layout/sessions")({
  component: SessionsPage,
  head: () => ({ meta: [{ title: "Sessions - Rock Climber" }] }),
})

function AddSessionDialog() {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const { register, handleSubmit, reset } = useForm<ClimbingSessionCreate>()

  const mutation = useMutation({
    mutationFn: (data: ClimbingSessionCreate) =>
      SessionsService.createSession({ requestBody: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sessions"] })
      toast.success("Session logged!")
      setOpen(false)
      reset()
    },
    onError: () => toast.error("Failed to log session"),
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          Log Session
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log Climbing Session</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit((data) => mutation.mutate(data))} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Date *</Label>
              <Input type="date" {...register("session_date", { required: true })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Duration (minutes)</Label>
              <Input
                type="number"
                {...register("duration_minutes", { valueAsNumber: true })}
                placeholder="90"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Location</Label>
            <Input {...register("location")} placeholder="e.g. Brooklyn Boulders" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Fatigue Level (1-10)</Label>
            <Input
              type="number"
              min={1}
              max={10}
              {...register("fatigue_level", { valueAsNumber: true })}
              placeholder="5"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Notes</Label>
            <Textarea {...register("notes")} placeholder="How did the session go?" rows={2} />
          </div>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Logging..." : "Log Session"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AddAttemptDialog({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const { register, handleSubmit, setValue, watch, reset } = useForm<SessionAttemptCreate>({
    defaultValues: { discipline: "bouldering", completed: false, attempts_count: 1 },
  })

  const mutation = useMutation({
    mutationFn: (data: SessionAttemptCreate) =>
      SessionsService.addAttempt({ id: sessionId, requestBody: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["session", sessionId] })
      toast.success("Attempt logged!")
      setOpen(false)
      reset()
    },
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Plus className="h-3 w-3 mr-1" />
          Add Attempt
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log Attempt</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit((data) => mutation.mutate(data))} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Discipline</Label>
              <Select
                value={watch("discipline")}
                onValueChange={(v) => setValue("discipline", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bouldering">Bouldering</SelectItem>
                  <SelectItem value="sport">Sport</SelectItem>
                  <SelectItem value="trad">Trad</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {watch("discipline") === "bouldering" ? (
              <div className="flex flex-col gap-1.5">
                <Label>V-Grade</Label>
                <Input
                  type="number"
                  min={0}
                  max={17}
                  {...register("grade_v", { valueAsNumber: true })}
                  placeholder="0-17"
                />
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <Label>YDS Grade</Label>
                <Input {...register("grade_yds")} placeholder="5.11a" />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Attempts</Label>
              <Input
                type="number"
                min={1}
                {...register("attempts_count", { valueAsNumber: true })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Style</Label>
              <Select
                value={watch("style") ?? ""}
                onValueChange={(v) => setValue("style", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select style" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="flash">Flash</SelectItem>
                  <SelectItem value="onsight">Onsight</SelectItem>
                  <SelectItem value="redpoint">Redpoint</SelectItem>
                  <SelectItem value="project">Project</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="completed"
              {...register("completed")}
              className="h-4 w-4"
            />
            <Label htmlFor="completed">Completed (sent)</Label>
          </div>

          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Logging..." : "Log Attempt"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function SessionCard({ session }: { session: any }) {
  const [expanded, setExpanded] = useState(false)
  const queryClient = useQueryClient()

  const { data: sessionDetail } = useQuery({
    queryKey: ["session", session.id],
    queryFn: () => SessionsService.readSession({ id: session.id }),
    enabled: expanded,
  })

  const deleteMutation = useMutation({
    mutationFn: () => SessionsService.deleteSession({ id: session.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sessions"] })
      toast.success("Session deleted")
    },
  })

  const deleteAttemptMutation = useMutation({
    mutationFn: (attemptId: string) =>
      SessionsService.deleteAttempt({ id: session.id, attemptId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["session", session.id] }),
  })

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">
              {new Date(session.session_date).toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
              })}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {session.location && `📍 ${session.location} · `}
              {session.duration_minutes && `${session.duration_minutes}min`}
              {session.fatigue_level && ` · Fatigue: ${session.fatigue_level}/10`}
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Hide" : "View"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => deleteMutation.mutate()}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      {expanded && (
        <CardContent>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium">Attempts</h4>
              <AddAttemptDialog sessionId={session.id} />
            </div>
            {sessionDetail?.attempts?.length === 0 && (
              <p className="text-sm text-muted-foreground">No attempts logged yet.</p>
            )}
            {sessionDetail?.attempts?.map((attempt: any) => (
              <div
                key={attempt.id}
                className="flex items-center justify-between text-sm border rounded-md px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <Badge variant={attempt.completed ? "default" : "outline"}>
                    {attempt.discipline === "bouldering"
                      ? `V${attempt.grade_v}`
                      : attempt.grade_yds ?? "?"}
                  </Badge>
                  {attempt.style && (
                    <span className="text-muted-foreground capitalize">{attempt.style}</span>
                  )}
                  <span className="text-muted-foreground">
                    {attempt.attempts_count}x {attempt.completed ? "✓ sent" : "working"}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 text-muted-foreground"
                  onClick={() => deleteAttemptMutation.mutate(attempt.id)}
                >
                  ×
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  )
}

function SessionsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["sessions"],
    queryFn: () => SessionsService.readSessions({ limit: 50 }),
  })

  const sessions = data?.data ?? []

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Climbing Sessions</h1>
          <p className="text-muted-foreground">Track your climbing activity and routes attempted</p>
        </div>
        <AddSessionDialog />
      </div>

      {isLoading && <p className="text-muted-foreground">Loading sessions...</p>}

      {!isLoading && sessions.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="rounded-full bg-muted p-4 mb-4">
            <Activity className="h-8 w-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold">No sessions yet</h3>
          <p className="text-muted-foreground">Log your first climbing session to get started</p>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {sessions.map((session) => (
          <SessionCard key={session.id} session={session} />
        ))}
      </div>
    </div>
  )
}
