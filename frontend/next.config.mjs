export default {
  async rewrites() {
    return ['auth','habits','ledger'].map(resource => ({
      source: '/api/' + resource + '/:path*',
      destination: 'http://127.0.0.1:5180/api/' + resource + '/:path*'
    }))
  }
}
