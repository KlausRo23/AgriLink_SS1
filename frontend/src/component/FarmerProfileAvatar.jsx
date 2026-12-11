import { useEffect, useState } from "react"
import { getAssetUrl, getMyFarmerProfile } from "../api/api"
import { useAuth } from "../context/useAuth"

export default function FarmerProfileAvatar() {
  const { user } = useAuth()
  const [profile, setProfile] = useState(null)
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => {
    let active = true

    getMyFarmerProfile()
      .then(({ data }) => {
        if (!data?.data) throw new Error("The farmer profile response was incomplete.")
        if (active) setProfile(data.data)
      })
      .catch(() => {
        if (active) console.warn("Could not load farmer profile avatar.")
      })

    return () => {
      active = false
    }
  }, [])

  const photoUrl = profile?.profile ? getAssetUrl(profile.profile) : ""
  if (photoUrl && !imageFailed) {
    return (
      <img
        className="farmer-profile-avatar-image"
        src={photoUrl}
        alt=""
        aria-hidden="true"
        onError={() => setImageFailed(true)}
      />
    )
  }

  return profile?.firstName?.trim()?.[0]?.toUpperCase()
    || user?.name?.trim()?.[0]?.toUpperCase()
    || "F"
}
