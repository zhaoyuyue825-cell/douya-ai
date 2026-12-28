import { useEffect, useState } from "react"
import { fetchPublicModels, type ModelInfo } from "@/lib/api"

export function useDocs() {
  const [models, setModels] = useState<ModelInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [errMsg, setErrMsg] = useState("")
  const [activeSection, setActiveSection] = useState("quickstart")

  useEffect(() => {
    let mounted = true
    setLoading(true)
    fetchPublicModels()
      .then((m) => mounted && setModels(m))
      .catch((e) => mounted && setErrMsg((e as Error).message))
      .finally(() => mounted && setLoading(false))
    return () => { mounted = false }
  }, [])

  function baseUrl() {
    return `${window.location.origin}/v1`
  }

  return { models, loading, errMsg, activeSection, setActiveSection, baseUrl }
}
