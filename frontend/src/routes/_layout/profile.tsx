import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { ProfilesService, type UserProfileUpdate } from "@/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

export const Route = createFileRoute("/_layout/profile")({
  component: ProfilePage,
  head: () => ({ meta: [{ title: "My Profile - Rock Climber" }] }),
})

function ProfilePage() {
  const queryClient = useQueryClient()

  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile"],
    queryFn: () => ProfilesService.readMyProfile(),
  })

  const { register, handleSubmit, setValue, watch } = useForm<UserProfileUpdate>()

  useEffect(() => {
    if (profile) {
      setValue("experience_level", profile.experience_level)
      setValue("years_climbing", profile.years_climbing ?? undefined)
      setValue("height_cm", profile.height_cm ?? undefined)
      setValue("weight_kg", profile.weight_kg ?? undefined)
      setValue("ape_index_cm", profile.ape_index_cm ?? undefined)
      setValue("preferred_discipline", profile.preferred_discipline ?? undefined)
      setValue("max_boulder_grade", profile.max_boulder_grade ?? undefined)
      setValue("max_sport_grade", profile.max_sport_grade ?? undefined)
      setValue("physical_limitations", profile.physical_limitations ?? undefined)
      setValue("injury_history", profile.injury_history ?? undefined)
      setValue("goals", profile.goals ?? undefined)
    }
  }, [profile, setValue])

  const mutation = useMutation({
    mutationFn: (data: UserProfileUpdate) =>
      ProfilesService.updateMyProfile({ requestBody: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] })
      toast.success("Profile updated!")
    },
    onError: () => toast.error("Failed to update profile"),
  })

  if (isLoading) return <div>Loading profile...</div>

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Climbing Profile</h1>
        <p className="text-muted-foreground">
          Your profile helps AI give better route suggestions and injury advice
        </p>
      </div>

      <form onSubmit={handleSubmit((data) => mutation.mutate(data))}>
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Experience</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <Label>Experience Level</Label>
                <Select
                  value={watch("experience_level") ?? "beginner"}
                  onValueChange={(v) => setValue("experience_level", v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="beginner">Beginner</SelectItem>
                    <SelectItem value="intermediate">Intermediate</SelectItem>
                    <SelectItem value="advanced">Advanced</SelectItem>
                    <SelectItem value="elite">Elite</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Preferred Discipline</Label>
                <Select
                  value={watch("preferred_discipline") ?? ""}
                  onValueChange={(v) => setValue("preferred_discipline", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Any" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bouldering">Bouldering</SelectItem>
                    <SelectItem value="sport">Sport</SelectItem>
                    <SelectItem value="trad">Trad</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Years Climbing</Label>
                <Input
                  type="number"
                  {...register("years_climbing", { valueAsNumber: true })}
                  placeholder="e.g. 3"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Max Boulder Grade (V-scale)</Label>
                <Input {...register("max_boulder_grade")} placeholder="e.g. V5" />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Max Sport Grade</Label>
                <Input {...register("max_sport_grade")} placeholder="e.g. 5.11a" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Physical Info</CardTitle>
              <CardDescription>Used for route difficulty calibration</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <Label>Height (cm)</Label>
                <Input
                  type="number"
                  {...register("height_cm", { valueAsNumber: true })}
                  placeholder="175"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Weight (kg)</Label>
                <Input
                  type="number"
                  {...register("weight_kg", { valueAsNumber: true })}
                  placeholder="70"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Ape Index (cm)</Label>
                <Input
                  type="number"
                  {...register("ape_index_cm", { valueAsNumber: true })}
                  placeholder="wingspan - height"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Health & Goals</CardTitle>
              <CardDescription>
                AI uses this to prevent injuries and tailor advice
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label>Physical Limitations</Label>
                <Textarea
                  {...register("physical_limitations")}
                  placeholder="e.g. Shoulder impingement on left side, avoid overhead lock-offs"
                  rows={3}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Injury History</Label>
                <Textarea
                  {...register("injury_history")}
                  placeholder="e.g. A2 pulley strain (2023, right ring finger), fully recovered"
                  rows={3}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Goals</Label>
                <Textarea
                  {...register("goals")}
                  placeholder="e.g. Send my first V7 by end of year, improve footwork technique"
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>

          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving..." : "Save Profile"}
          </Button>
        </div>
      </form>
    </div>
  )
}
