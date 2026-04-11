import { createFileRoute } from "@tanstack/react-router"
import {
  AlertTriangle,
  Brain,
  Calendar,
  Camera,
  Loader2,
  Mountain,
  Upload,
  X,
} from "lucide-react"
import { useRef, useState } from "react"

import { useAIStream } from "@/hooks/useAIStream"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"

export const Route = createFileRoute("/_layout/ai")({
  component: AICoachPage,
  head: () => ({ meta: [{ title: "AI Coach - Rock Climber" }] }),
})

/** Resize + compress an image to at most maxPx on its longest side, returning a JPEG Blob. */
async function compressImage(file: File, maxPx = 1920, quality = 0.82): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      let { width, height } = img
      if (width <= maxPx && height <= maxPx) {
        // Already small enough — still re-encode to JPEG to strip metadata
        quality = Math.min(quality, 0.9)
      }
      const scale = Math.min(1, maxPx / Math.max(width, height))
      width = Math.round(width * scale)
      height = Math.round(height * scale)

      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext("2d")!
      ctx.drawImage(img, 0, 0, width, height)
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error("Canvas toBlob failed"))
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }))
        },
        "image/jpeg",
        quality,
      )
    }
    img.onerror = reject
    img.src = url
  })
}

function StreamingOutput({
  content,
  isStreaming,
  error,
  placeholder,
}: {
  content: string
  isStreaming: boolean
  error: string | null
  placeholder: string
}) {
  if (error) {
    return (
      <div className="rounded-md bg-destructive/10 border border-destructive/20 p-4 text-sm text-destructive">
        {error}
      </div>
    )
  }
  if (!content && !isStreaming) {
    return <p className="text-muted-foreground text-sm italic">{placeholder}</p>
  }
  return (
    <div className="relative">
      <div className="rounded-md border bg-muted/30 p-4 text-sm whitespace-pre-wrap leading-relaxed min-h-24">
        {content}
        {isStreaming && (
          <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-0.5 align-text-bottom" />
        )}
      </div>
    </div>
  )
}

function WallRoutePlanner() {
  const { content, isStreaming, error, startStreamWithForm } = useAIStream()
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [compressing, setCompressing] = useState(false)
  const [challengeLevel, setChallengeLevel] = useState("moderate")
  const [sessionNotes, setSessionNotes] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadFile = async (file: File) => {
    setCompressing(true)
    try {
      const compressed = await compressImage(file)
      setImageFile(compressed)
      const reader = new FileReader()
      reader.onload = (ev) => setPreview(ev.target?.result as string)
      reader.readAsDataURL(compressed)
    } finally {
      setCompressing(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) loadFile(file)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file) loadFile(file)
  }

  const handleSubmit = async () => {
    if (!imageFile) return
    const formData = new FormData()
    formData.append("image", imageFile)
    formData.append(
      "preferences",
      JSON.stringify({ challenge_level: challengeLevel, notes: sessionNotes })
    )
    await startStreamWithForm("/ai/plan-wall-route", formData)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border-2 border-dashed p-4 text-center">
        {preview ? (
          <div className="relative inline-block">
            <img
              src={preview}
              alt="Wall preview"
              className="max-h-64 max-w-full rounded-md object-contain mx-auto"
            />
            <Button
              variant="secondary"
              size="sm"
              className="absolute top-2 right-2"
              onClick={() => {
                setImageFile(null)
                setPreview(null)
              }}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        ) : (
          <div
            className="flex flex-col items-center gap-2 py-8 cursor-pointer"
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => !compressing && fileInputRef.current?.click()}
          >
            <div className="rounded-full bg-muted p-3">
              {compressing
                ? <Loader2 className="h-6 w-6 text-muted-foreground animate-spin" />
                : <Camera className="h-6 w-6 text-muted-foreground" />}
            </div>
            <p className="text-sm font-medium">
              {compressing ? "Compressing image…" : "Drop a wall photo here"}
            </p>
            <p className="text-xs text-muted-foreground">or click to browse (JPEG, PNG, WEBP)</p>
            <Button variant="outline" size="sm" disabled={compressing}>
              <Upload className="h-4 w-4 mr-2" />
              Choose Photo
            </Button>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-1.5">
          <Label>Challenge Level</Label>
          <Select value={challengeLevel} onValueChange={setChallengeLevel}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="comfortable">Comfortable (easier, technique focus)</SelectItem>
              <SelectItem value="moderate">Moderate (my current level)</SelectItem>
              <SelectItem value="challenging">Challenging (push my limits)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Session Notes (optional)</Label>
          <Textarea
            value={sessionNotes}
            onChange={(e) => setSessionNotes(e.target.value)}
            placeholder="e.g. warm-up session, focused on footwork"
            rows={1}
          />
        </div>
      </div>

      <Button
        onClick={handleSubmit}
        disabled={!imageFile || isStreaming || compressing}
        className="w-full"
        size="lg"
      >
        {isStreaming ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Analyzing wall...
          </>
        ) : (
          <>
            <Brain className="h-4 w-4 mr-2" />
            Plan My Route
          </>
        )}
      </Button>

      <StreamingOutput
        content={content}
        isStreaming={isStreaming}
        error={error}
        placeholder="Upload a photo of the climbing wall and click 'Plan My Route' to get AI-powered route suggestions tailored to your profile."
      />
    </div>
  )
}

function InjuryCheckPanel() {
  const { content, isStreaming, error, startStream } = useAIStream()

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Claude will analyze your recent climbing sessions and alert you to potential injury risks
        based on your training volume, fatigue patterns, and physical limitations.
      </p>
      <Button
        onClick={() => startStream("/ai/injury-check", {})}
        disabled={isStreaming}
        variant="outline"
        className="w-full"
      >
        {isStreaming ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Analyzing...
          </>
        ) : (
          <>
            <AlertTriangle className="h-4 w-4 mr-2" />
            Run Injury Risk Check
          </>
        )}
      </Button>
      <StreamingOutput
        content={content}
        isStreaming={isStreaming}
        error={error}
        placeholder="Click above to get an AI injury risk assessment based on your last 30 days of sessions."
      />
    </div>
  )
}

function RouteSuggestionsPanel() {
  const { content, isStreaming, error, startStream } = useAIStream()

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Claude will recommend routes from the community database based on your skill level,
        recent climbing history, and personal goals.
      </p>
      <Button
        onClick={() => startStream("/ai/route-suggestions", {})}
        disabled={isStreaming}
        variant="outline"
        className="w-full"
      >
        {isStreaming ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Generating...
          </>
        ) : (
          <>
            <Mountain className="h-4 w-4 mr-2" />
            Get Route Recommendations
          </>
        )}
      </Button>
      <StreamingOutput
        content={content}
        isStreaming={isStreaming}
        error={error}
        placeholder="Click above to get personalized route recommendations from your community's route database."
      />
    </div>
  )
}

function TrainingPlanPanel() {
  const { content, isStreaming, error, startStream } = useAIStream()

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Claude will build a personalized 4-week training plan based on your current level,
        grade pyramid, and goals — including finger training, strength work, and recovery.
      </p>
      <Button
        onClick={() => startStream("/ai/training-plan", {})}
        disabled={isStreaming}
        variant="outline"
        className="w-full"
      >
        {isStreaming ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Building plan...
          </>
        ) : (
          <>
            <Calendar className="h-4 w-4 mr-2" />
            Generate Training Plan
          </>
        )}
      </Button>
      <StreamingOutput
        content={content}
        isStreaming={isStreaming}
        error={error}
        placeholder="Click above to generate a personalized 4-week training plan tailored to your climbing level and goals."
      />
    </div>
  )
}

function AICoachPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Brain className="h-6 w-6" />
          AI Climbing Coach
        </h1>
        <p className="text-muted-foreground">
          Powered by Claude — upload a wall photo or get personalized coaching advice
        </p>
      </div>

      <Tabs defaultValue="wall-planner">
        <TabsList className="grid grid-cols-4 w-full">
          <TabsTrigger value="wall-planner" className="flex items-center gap-1.5">
            <Camera className="h-4 w-4" />
            <span className="hidden sm:inline">Wall Planner</span>
            <Badge variant="secondary" className="ml-1 text-xs hidden sm:inline-flex">New</Badge>
          </TabsTrigger>
          <TabsTrigger value="injury-check">
            <AlertTriangle className="h-4 w-4 sm:mr-1.5" />
            <span className="hidden sm:inline">Injury Check</span>
          </TabsTrigger>
          <TabsTrigger value="route-suggestions">
            <Mountain className="h-4 w-4 sm:mr-1.5" />
            <span className="hidden sm:inline">Routes</span>
          </TabsTrigger>
          <TabsTrigger value="training-plan">
            <Calendar className="h-4 w-4 sm:mr-1.5" />
            <span className="hidden sm:inline">Training</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="wall-planner">
          <Card>
            <CardHeader>
              <CardTitle>Route Planner — Wall Analysis</CardTitle>
              <CardDescription>
                Upload a photo of a climbing wall and Claude will analyze the holds and suggest
                an optimal route based on your profile and preferences.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <WallRoutePlanner />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="injury-check">
          <Card>
            <CardHeader>
              <CardTitle>Injury Risk Assessment</CardTitle>
              <CardDescription>
                AI analysis of your recent climbing patterns to identify overuse and injury risks.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <InjuryCheckPanel />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="route-suggestions">
          <Card>
            <CardHeader>
              <CardTitle>Route Recommendations</CardTitle>
              <CardDescription>
                Personalized route picks from the community database based on your level and history.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RouteSuggestionsPanel />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="training-plan">
          <Card>
            <CardHeader>
              <CardTitle>Training Plan Generator</CardTitle>
              <CardDescription>
                A 4-week structured plan tailored to your current level, goals, and schedule.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TrainingPlanPanel />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
