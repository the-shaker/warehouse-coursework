#!/bin/sh
set -eu

tag=${1:?Pass the Docker image tag}
cluster=${K3D_CLUSTER:-kursach-wms}
context="k3d-$cluster"
case "$tag" in
  *[!a-zA-Z0-9._-]*) printf '%s\n' "Invalid image tag" >&2; exit 1 ;;
esac

archive=$(mktemp --suffix=.tar)
trap 'rm -f -- "$archive"' EXIT
platform=$(docker version --format '{{.Server.Os}}/{{.Server.Arch}}')
docker image save --platform "$platform" --output "$archive" \
  "wms-gateway:$tag" "wms-inventory:$tag" "wms-fulfillment:$tag" mongo:8.0
k3d image import --mode direct --cluster "$cluster" "$archive"
kubectl --context "$context" create namespace wms --dry-run=client -o yaml | kubectl --context "$context" apply -f -
kube() { kubectl --context "$context" -n wms "$@"; }
kube apply -f k8s/mongo.yaml
kube rollout status statefulset/mongo --timeout=150s
kube create configmap mongo-init-script --from-file=scripts/init-replica.js --dry-run=client -o yaml | kube apply -f -
kube apply -f k8s/mongo-init.yaml
kube wait --for=condition=complete job/mongo-init --timeout=120s
sed "s/WMS_IMAGE_TAG/$tag/g" k8s/apps.yaml | kube apply -f -
for service in inventory fulfillment gateway; do
  kube rollout status "deployment/$service" --timeout=120s
done
