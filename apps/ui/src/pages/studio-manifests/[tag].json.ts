import type { APIRoute, GetStaticPaths } from 'astro'
import type { ComponentManifest, StudioManifest } from '../../store/manifest-declaration-item'
import { componentManifests } from '../../store/component-manifests'

// The studio needs the selected element and the owners of its inherited/slot CSS variables.
// Keep the full custom-elements manifests on the build server.
export const getStaticPaths: GetStaticPaths = () =>
  Object.values(componentManifests).map((manifest) => ({
    params: { tag: manifest.tagName },
    props: { manifest },
  }))

export const GET: APIRoute = ({ props }) => {
  const { manifest } = props as { manifest: ComponentManifest }
  const tags = [manifest.tagName, ...manifest.internalComponents, ...manifest.slotComponents]
  return Response.json(Object.fromEntries(tags.filter((tag) => componentManifests[tag]).map((tag) => [tag, forStudio(componentManifests[tag])])))
}

function forStudio({ host, tagName, attributes, cssProperties, allCssProperties, internalComponents, slotComponents }: ComponentManifest): StudioManifest {
  return { host, tagName, attributes, cssProperties, allCssProperties, internalComponents, slotComponents }
}
