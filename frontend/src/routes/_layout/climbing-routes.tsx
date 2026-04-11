import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Mountain, Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { ClimbingRoutesService, type ClimbingRouteCreate } from "@/client"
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
import useAuth from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout/climbing-routes")({
  component: ClimbingRoutesPage,
  head: () => ({ meta: [{ title: "Routes - Rock Climber" }] }),
})

function gradeBadgeVariant(discipline: string) {
  return discipline === "bouldering" ? "secondary" : "outline"
}

function gradeLabel(route: { discipline: string; grade_v?: number | null; grade_yds?: string | null }) {
  if (route.discipline === "bouldering" && route.grade_v !== null && route.grade_v !== undefined) {
    return `V${route.grade_v}`
  }
  return route.grade_yds ?? "Ungraded"
}

function AddRouteDialog() {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const { register, handleSubmit, setValue, watch, reset } = useForm<ClimbingRouteCreate>({
    defaultValues: { discipline: "bouldering" },
  })

  const mutation = useMutation({
    mutationFn: (data: ClimbingRouteCreate) =>
      ClimbingRoutesService.createClimbingRoute({ requestBody: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["climbing-routes"] })
      toast.success("Route submitted!")
      setOpen(false)
      reset()
    },
    onError: () => toast.error("Failed to submit route"),
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          Submit Route
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Submit a Climbing Route</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit((data) => mutation.mutate(data))} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>Route Name *</Label>
            <Input {...register("name", { required: true })} placeholder="e.g. The Crimson Dyno" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Discipline *</Label>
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
                <Input {...register("grade_yds")} placeholder="e.g. 5.11a" />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Location</Label>
            <Input {...register("location_name")} placeholder="e.g. Rumney, NH" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Description</Label>
            <Textarea {...register("description")} placeholder="Describe the route..." rows={2} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Beta / Tips</Label>
            <Textarea {...register("beta")} placeholder="Key moves, sequences, tips..." rows={2} />
          </div>

          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Submitting..." : "Submit Route"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ClimbingRoutesPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [discipline, setDiscipline] = useState<string | undefined>()

  const { data, isLoading } = useQuery({
    queryKey: ["climbing-routes", { discipline }],
    queryFn: () =>
      ClimbingRoutesService.readClimbingRoutes({ discipline }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => ClimbingRoutesService.deleteClimbingRoute({ id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["climbing-routes"] })
      toast.success("Route deleted")
    },
  })

  const routes = data?.data ?? []

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Climbing Routes</h1>
          <p className="text-muted-foreground">Browse and submit community routes</p>
        </div>
        <AddRouteDialog />
      </div>

      {/* Discipline filter */}
      <div className="flex gap-2">
        {["All", "bouldering", "sport", "trad"].map((d) => (
          <Button
            key={d}
            variant={
              (d === "All" && !discipline) || discipline === d ? "default" : "outline"
            }
            size="sm"
            onClick={() => setDiscipline(d === "All" ? undefined : d)}
          >
            {d.charAt(0).toUpperCase() + d.slice(1)}
          </Button>
        ))}
      </div>

      {isLoading && <p className="text-muted-foreground">Loading routes...</p>}

      {!isLoading && routes.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="rounded-full bg-muted p-4 mb-4">
            <Mountain className="h-8 w-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold">No routes yet</h3>
          <p className="text-muted-foreground">Be the first to submit a route!</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {routes.map((route) => (
          <Card key={route.id}>
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="text-base leading-tight">{route.name}</CardTitle>
                <div className="flex items-center gap-1 shrink-0">
                  <Badge variant={gradeBadgeVariant(route.discipline)}>
                    {gradeLabel(route)}
                  </Badge>
                  {route.is_verified && (
                    <Badge variant="default" className="text-xs">✓</Badge>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground capitalize">{route.discipline}</p>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {route.location_name && (
                <p className="text-sm text-muted-foreground">📍 {route.location_name}</p>
              )}
              {route.description && (
                <p className="text-sm line-clamp-2">{route.description}</p>
              )}
              {route.beta && (
                <p className="text-xs text-muted-foreground italic line-clamp-2">
                  💡 {route.beta}
                </p>
              )}
              {route.ai_analysis && (
                <details className="text-xs">
                  <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                    AI Analysis
                  </summary>
                  <p className="mt-1 text-muted-foreground">{route.ai_analysis}</p>
                </details>
              )}
              {user?.id === route.submitted_by_id && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-end text-destructive hover:text-destructive"
                  onClick={() => deleteMutation.mutate(route.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
