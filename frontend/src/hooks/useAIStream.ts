import { useState } from "react"

const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")

export function useAIStream() {
  const [content, setContent] = useState("")
  const [isStreaming, setIsStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setContent("")
    setError(null)
  }

  const startStream = async (endpoint: string, body: object) => {
    setIsStreaming(true)
    setContent("")
    setError(null)
    const token = localStorage.getItem("access_token")
    try {
      const res = await fetch(`${API_BASE}/api/v1${endpoint}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const text = await res.text()
        setError(`Request failed: ${res.status} ${text}`)
        return
      }
      const reader = res.body!.getReader()
      const dec = new TextDecoder()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        for (const line of dec.decode(value).split("\n\n")) {
          if (line.startsWith("data: ") && !line.includes("[DONE]")) {
            try {
              setContent((prev) => prev + JSON.parse(line.slice(6)))
            } catch {
              setContent((prev) => prev + line.slice(6))
            }
          }
        }
      }
    } catch (e) {
      setError(String(e))
    } finally {
      setIsStreaming(false)
    }
  }

  const startStreamWithForm = async (endpoint: string, formData: FormData) => {
    setIsStreaming(true)
    setContent("")
    setError(null)
    const token = localStorage.getItem("access_token")
    try {
      const res = await fetch(`${API_BASE}/api/v1${endpoint}`, {
        method: "POST",
        headers: {
          // NOTE: Do NOT set Content-Type — browser sets multipart boundary automatically
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      })
      if (!res.ok) {
        const text = await res.text()
        setError(`Request failed: ${res.status} ${text}`)
        return
      }
      const reader = res.body!.getReader()
      const dec = new TextDecoder()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        for (const line of dec.decode(value).split("\n\n")) {
          if (line.startsWith("data: ") && !line.includes("[DONE]")) {
            try {
              setContent((prev) => prev + JSON.parse(line.slice(6)))
            } catch {
              setContent((prev) => prev + line.slice(6))
            }
          }
        }
      }
    } catch (e) {
      setError(String(e))
    } finally {
      setIsStreaming(false)
    }
  }

  return { content, isStreaming, error, reset, startStream, startStreamWithForm }
}
