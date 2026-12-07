import type { Feature, FeatureCollection, Geometry, MultiLineString, Position } from "geojson"

export interface AreaProperties {
  codarea: string
}

export type IbgeFeature = Feature<Geometry, AreaProperties>
export type IbgeFeatureCollection = FeatureCollection<Geometry, AreaProperties>
export type AmazoniaLegalBoundary = FeatureCollection<MultiLineString>

/** [nome, sigla_uf, amazonia_legal (0 | 1)] */
export type MunicipalityRecord = [string, string, number]
export type MunicipalityLookup = Record<string, MunicipalityRecord>

const statesCache: { promise?: Promise<IbgeFeatureCollection> } = {}
const lookupCache: { promise?: Promise<MunicipalityLookup> } = {}
const amazoniaBoundaryCache: { promise?: Promise<AmazoniaLegalBoundary> } = {}
const amazoniaMunsCache: { promise?: Promise<IbgeFeatureCollection> } = {}
const stateMunicipalitiesCache = new Map<string, Promise<IbgeFeatureCollection>>()

/**
 * Normaliza a orientação dos anéis GeoJSON (RFC 7946 -> convenção esférica do d3-geo:
 * anéis externos no sentido horário, furos no sentido anti-horário).
 */
function rewindRing(ring: Position[], clockwise: boolean): Position[] {
  let signedArea = 0
  for (let i = 0, n = ring.length - 1; i < n; i++) {
    signedArea += (ring[i + 1][0] - ring[i][0]) * (ring[i + 1][1] + ring[i][1])
  }
  if ((signedArea > 0) !== clockwise) {
    return [...ring].reverse()
  }
  return ring
}

function rewindGeometry(geom: Geometry): Geometry {
  if (geom.type === "Polygon") {
    return {
      ...geom,
      coordinates: geom.coordinates.map((ring, idx) => rewindRing(ring, idx === 0)),
    }
  }
  if (geom.type === "MultiPolygon") {
    return {
      ...geom,
      coordinates: geom.coordinates.map((polygon) =>
        polygon.map((ring, idx) => rewindRing(ring, idx === 0))
      ),
    }
  }
  return geom
}

export function rewindFeatureCollection(fc: IbgeFeatureCollection): IbgeFeatureCollection {
  return {
    ...fc,
    features: fc.features.map((feature) => ({
      ...feature,
      properties: {
        codarea: String(feature.properties?.codarea ?? "").trim(),
      },
      geometry: rewindGeometry(feature.geometry),
    })),
  }
}

export function loadBrazilStates(): Promise<IbgeFeatureCollection> {
  if (!statesCache.promise) {
    statesCache.promise = fetch("/geo/br_estados.json")
      .then((res) => {
        if (!res.ok) throw new Error(`Falha ao carregar malha dos estados (${res.status})`)
        return res.json() as Promise<IbgeFeatureCollection>
      })
      .then(rewindFeatureCollection)
      .catch((err) => {
        statesCache.promise = undefined
        throw err
      })
  }
  return statesCache.promise
}

export function loadMunicipalitiesLookup(): Promise<MunicipalityLookup> {
  if (!lookupCache.promise) {
    lookupCache.promise = fetch("/geo/municipios_lookup.json")
      .then((res) => {
        if (!res.ok) throw new Error(`Falha ao carregar catálogo municipal (${res.status})`)
        return res.json() as Promise<MunicipalityLookup>
      })
      .catch((err) => {
        lookupCache.promise = undefined
        throw err
      })
  }
  return lookupCache.promise
}

export function loadAmazoniaLegalBoundary(): Promise<AmazoniaLegalBoundary> {
  if (!amazoniaBoundaryCache.promise) {
    amazoniaBoundaryCache.promise = fetch("/geo/amazonia_legal.json")
      .then((res) => {
        if (!res.ok) throw new Error(`Falha ao carregar contorno da Amazônia Legal (${res.status})`)
        return res.json() as Promise<AmazoniaLegalBoundary>
      })
      .catch((err) => {
        amazoniaBoundaryCache.promise = undefined
        throw err
      })
  }
  return amazoniaBoundaryCache.promise
}

export function loadAmazoniaLegalMunicipalities(): Promise<IbgeFeatureCollection> {
  if (!amazoniaMunsCache.promise) {
    amazoniaMunsCache.promise = fetch("/geo/amazonia_legal_municipios.json")
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Falha ao carregar municípios da Amazônia Legal (${res.status})`)
        }
        return res.json() as Promise<IbgeFeatureCollection>
      })
      .then(rewindFeatureCollection)
      .catch((err) => {
        amazoniaMunsCache.promise = undefined
        throw err
      })
  }
  return amazoniaMunsCache.promise
}

export function fetchStateMunicipalities(ufCode: string): Promise<IbgeFeatureCollection> {
  const cached = stateMunicipalitiesCache.get(ufCode)
  if (cached) return cached

  const url = `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${ufCode}?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio`

  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) {
        throw new Error(`IBGE retornou HTTP ${res.status} para UF ${ufCode}`)
      }
      return res.json() as Promise<IbgeFeatureCollection>
    })
    .then(rewindFeatureCollection)
    .catch((err) => {
      stateMunicipalitiesCache.delete(ufCode)
      throw err
    })

  stateMunicipalitiesCache.set(ufCode, promise)
  return promise
}
