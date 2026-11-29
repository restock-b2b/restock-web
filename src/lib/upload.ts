/**
 * Options for an `openapi-fetch` call that uploads one file as the `multipart/form-data` field
 * `file`, as the API's upload endpoints expect (product images, company logo).
 *
 * The generated types describe the field as a string (OpenAPI's `format: binary`); the serializer
 * puts the real `File` into a `FormData`, and the browser sets the multipart boundary itself.
 */
export function fileBody(file: File) {
  return {
    body: { file: file as unknown as string },
    bodySerializer: (body: { file?: string } | undefined) => {
      const form = new FormData()
      if (body?.file) form.append('file', body.file as unknown as Blob)
      return form
    },
  }
}
