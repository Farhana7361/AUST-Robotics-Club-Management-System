import api from './apiClient.js'
export async function upload(file) {
  if (file.size > 5242880) throw Error('Files must be 5 MB or smaller')
  const data = await new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onerror = () => reject(Error('File read failed'))
    r.onload = () => resolve(r.result.split(',')[1])
    r.readAsDataURL(file)
  })
  return (await api.post('/files', { name: file.name, data })).file_id
}
