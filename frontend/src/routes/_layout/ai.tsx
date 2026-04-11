import { createFileRoute } from "@tanstack/react-router"
import {
  AlertTriangle,
  Brain,
  Calendar,
  Camera,
  ChevronDown,
  ChevronUp,
  Loader2,
  Mountain,
  Upload,
  X,
  Zap,
} from "lucide-react"
import { useRef, useState } from "react"

import { useAIStream } from "@/hooks/useAIStream"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"

export const Route = createFileRoute("/_layout/ai")({
  component: AICoachPage,
  head: () => ({ meta: [{ title: "AI Coach - AchieveMount" }] }),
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

const BRIEF_CUTOFF = 320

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
  const [expanded, setExpanded] = useState(false)
  const isLong = !isStreaming && content.length > BRIEF_CUTOFF
  const displayContent = isLong && !expanded ? content.slice(0, BRIEF_CUTOFF) + "…" : content

  if (error) {
    return (
      <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
        {error}
      </div>
    )
  }

  if (!content && !isStreaming) {
    return (
      <div className="rounded-lg border border-dashed p-4 text-center">
        <p className="text-sm text-muted-foreground">{placeholder}</p>
      </div>
    )
  }

  return (
    <div className="rounded-lg border bg-card card-shadow overflow-hidden">
      <div className="p-4 text-sm leading-relaxed whitespace-pre-wrap">
        {displayContent}
        {isStreaming && (
          <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-0.5 align-text-bottom rounded-sm" />
        )}
      </div>
      {isLong && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="w-full flex items-center justify-center gap-1.5 border-t py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors"
        >
          {expanded ? (
            <><ChevronUp className="h-3.5 w-3.5" /> Show less</>
          ) : (
            <><ChevronDown className="h-3.5 w-3.5" /> Read full analysis</>
          )}
        </button>
      )}
    </div>
  )
}

function ModeToggle({
  brief,
  onChange,
}: {
  brief: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-center gap-1 rounded-lg border p-1 w-fit">
      <button
        onClick={() => onChange(true)}
        className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
          brief ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <Zap className="h-3 w-3" />
        Brief
      </button>
      <button
        onClick={() => onChange(false)}
        className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
          !brief ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <Brain className="h-3 w-3" />
        Detailed
      </button>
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
  const [brief, setBrief] = useState(true)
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
      JSON.stringify({ challenge_level: challengeLevel, notes: sessionNotes, brief })
    )
    await startStreamWithForm("/ai/plan-wall-route", formData)
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Image upload */}
      <div
        className="rounded-xl border-2 border-dashed transition-colors hover:border-primary/50 cursor-pointer"
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        onClick={() => !preview && !compressing && fileInputRef.current?.click()}
      >
        {preview ? (
          <div className="relative p-2">
            <img
              src={preview}
              alt="Wall preview"
              className="max-h-52 max-w-full rounded-lg object-contain mx-auto"
            />
            <Button
              variant="secondary"
              size="sm"
              className="absolute top-4 right-4"
              onClick={(e) => {
                e.stopPropagation()
                setImageFile(null)
                setPreview(null)
              }}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 py-10">
            <div className="rounded-full bg-primary/10 p-3">
              {compressing
                ? <Loader2 className="h-6 w-6 text-primary animate-spin" />
                : <Camera className="h-6 w-6 text-primary" />}
            </div>
            <p className="text-sm font-medium">
              {compressing ? "Compressing…" : "Drop a wall photo here"}
            </p>
            <p className="text-xs text-muted-foreground">JPEG · PNG · WEBP</p>
            <Button variant="outline" size="sm" disabled={compressing} className="mt-1">
              <Upload className="h-3.5 w-3.5 mr-1.5" />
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

      {/* Controls row */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5 flex-1 min-w-32">
          <Label className="text-xs">Challenge Level</Label>
          <Select value={challengeLevel} onValueChange={setChallengeLevel}>
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="comfortable">Comfortable</SelectItem>
              <SelectItem value="moderate">Moderate</SelectItem>
              <SelectItem value="challenging">Challenging</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5 flex-1 min-w-40">
          <Label className="text-xs">Notes (optional)</Label>
          <Textarea
            value={sessionNotes}
            onChange={(e) => setSessionNotes(e.target.value)}
            placeholder="e.g. focusing on footwork"
            rows={1}
            className="min-h-9 resize-none"
          />
        </div>
        <ModeToggle brief={brief} onChange={setBrief} />
      </div>

      <Button
        onClick={handleSubmit}
        disabled={!imageFile || isStreaming || compressing}
        className="w-full"
        size="lg"
      >
        {isStreaming ? (
          <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Analyzing wall…</>
        ) : (
          <><Brain className="h-4 w-4 mr-2" />Plan My Route</>
        )}
      </Button>

      <StreamingOutput
        content={content}
        isStreaming={isStreaming}
        error={error}
        placeholder="Upload a wall photo to get AI-powered route suggestions."
      />
    </div>
  )
}

function SimpleAIPanel({
  endpoint,
  icon: Icon,
  label,
  loadingLabel,
  placeholder,
}: {
  endpoint: string
  icon: React.ComponentType<{ className?: string }>
  label: string
  loadingLabel: string
  placeholder: string
}) {
  const { content, isStreaming, error, startStream } = useAIStream()
  const [brief, setBrief] = useState(true)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <ModeToggle brief={brief} onChange={setBrief} />
        <Button
          onClick={() => startStream(endpoint, { brief })}
          disabled={isStreaming}
          size="sm"
        >
          {isStreaming ? (
            <><Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />{loadingLabel}</>
          ) : (
            <><Icon className="h-3.5 w-3.5 mr-1.5" />{label}</>
          )}
        </Button>
      </div>
      <StreamingOutput
        content={content}
        isStreaming={isStreaming}
        error={error}
        placeholder={placeholder}
      />
    </div>
  )
}

function AICoachPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl gradient-hero border p-6">
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
          <div className="rounded-lg bg-primary/10 p-2">
            <Brain className="h-6 w-6 text-primary" />
          </div>
          AI Coach
        </h1>
        <p className="text-muted-foreground mt-1">
          Powered by Claude — personalized insights from your climbing data
        </p>
      </div>

      <Tabs defaultValue="wall-planner">
        <TabsList className="w-full grid grid-cols-4">
          <TabsTrigger value="wall-planner" className="gap-1.5">
            <Camera className="h-4 w-4" />
            <span className="hidden sm:inline">Wall Planner</span>
            <Badge variant="secondary" className="text-xs hidden sm:inline-flex px-1 py-0">New</Badge>
          </TabsTrigger>
          <TabsTrigger value="injury-check" className="gap-1.5">
            <AlertTriangle className="h-4 w-4" />
            <span className="hidden sm:inline">Injury</span>
          </TabsTrigger>
          <TabsTrigger value="route-suggestions" className="gap-1.5">
            <Mountain className="h-4 w-4" />
            <span className="hidden sm:inline">Routes</span>
          </TabsTrigger>
          <TabsTrigger value="training-plan" className="gap-1.5">
            <Calendar className="h-4 w-4" />
            <span className="hidden sm:inline">Training</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="wall-planner" className="mt-4">
          <Card className="card-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Camera className="h-4 w-4 text-primary" />
                Wall Route Planner
              </CardTitle>
            </CardHeader>
            <CardContent>
              <WallRoutePlanner />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="injury-check" className="mt-4">
          <Card className="card-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-accent" />
                Injury Risk Check
              </CardTitle>
            </CardHeader>
            <CardContent>
              <SimpleAIPanel
                endpoint="/ai/injury-check"
                icon={AlertTriangle}
                label="Run Check"
                loadingLabel="Analyzing…"
                placeholder="Run a check to get injury risk insights from your recent sessions."
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="route-suggestions" className="mt-4">
          <Card className="card-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Mountain className="h-4 w-4 text-primary" />
                Route Recommendations
              </CardTitle>
            </CardHeader>
            <CardContent>
              <SimpleAIPanel
                endpoint="/ai/route-suggestions"
                icon={Mountain}
                label="Get Picks"
                loadingLabel="Finding routes…"
                placeholder="Get personalized route picks based on your level and history."
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="training-plan" className="mt-4">
          <Card className="card-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" />
                Training Plan
              </CardTitle>
            </CardHeader>
            <CardContent>
              <SimpleAIPanel
                endpoint="/ai/training-plan"
                icon={Calendar}
                label="Build Plan"
                loadingLabel="Building…"
                placeholder="Generate a structured training plan tailored to your climbing level and goals."
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
