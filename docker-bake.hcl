variable "REGISTRY" {
  default = "ghcr.io/hisettetom"
}

variable "TAG" {
  default = "latest"
}

group "default" {
  targets = ["server", "web"]
}

target "base" {
  context = "."
}

target "server" {
  inherits   = ["base"]
  dockerfile = "apps/server/Dockerfile"
  tags       = ["${REGISTRY}/c2i_forum-server:${TAG}"]
}

target "web" {
  inherits   = ["base"]
  dockerfile = "apps/web/Dockerfile"
  tags       = ["${REGISTRY}/c2i_forum-web:${TAG}"]
  args = {
    VITE_SERVER_URL = "https://forum.c2i.club"
  }
}
