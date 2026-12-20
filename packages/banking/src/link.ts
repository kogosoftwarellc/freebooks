type Link = {
  create(options: { token: string; onSuccess: (token: string) => void; onExit: () => void }): {
    open(): void
    destroy(): void
  }
}
export async function openLink(token: string) {
  const api = () => (window as Window & { Plaid?: Link }).Plaid
  if (!api())
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js'
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Could not load bank connection.'))
      document.head.append(script)
    })
  return new Promise<string>((resolve, reject) => {
    const handler = api()!.create({
      token,
      onSuccess(value) {
        handler.destroy()
        resolve(value)
      },
      onExit() {
        handler.destroy()
        reject(new Error('Connection cancelled.'))
      },
    })
    handler.open()
  })
}
