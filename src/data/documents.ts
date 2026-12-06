import { ticket } from '../mock'
import faq from './faq.json'
import stationGuides from './station-guides.json'

let database: Promise<IDBDatabase> | undefined

function openDocuments() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('mahsr-public-documents', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('documents')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('The public document database is blocked.'))
  })
}

async function readDocument<T extends { version: number }>(key: string, bundled: T): Promise<T> {
  try {
    const connection = await (database ??= openDocuments())
    return await new Promise<T>((resolve, reject) => {
      const transaction = connection.transaction('documents', 'readwrite')
      const store = transaction.objectStore('documents')
      const request = store.get(key)
      let document = bundled
      request.onsuccess = () => {
        const saved = request.result as T | undefined
        if (saved?.version === bundled.version) document = saved
        else store.put(bundled, key)
      }
      transaction.oncomplete = () => resolve(document)
      transaction.onabort = () => reject(transaction.error)
    })
  } catch {
    // The bundled document also works when private browsing or browser policy blocks IndexedDB.
    return bundled
  }
}

export const stationGuide = readDocument('station-guides', stationGuides)
  .then(document => document.guides.BKC)

export const sampleAnswers = readDocument('faq:en', faq)
  .then(document => document.entries.map(entry => ({
    ...entry,
    answer: entry.answer
      .replaceAll('{platform}', ticket.platform)
      .replaceAll('{gate}', ticket.gate)
      .replaceAll('{coach}', ticket.coach),
  })))
