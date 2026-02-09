import L from "leaflet"
import "leaflet/dist/leaflet.css"

// Fix default marker icon paths in bundlers
const defaultIconProto = L.Icon.Default.prototype as L.Icon.Default & {
  _getIconUrl?: () => string
}
delete defaultIconProto._getIconUrl

L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
})
