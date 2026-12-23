export default {
  async rewrites() {
    return [{source:'/api/auth/:path*', destination:'http://127.0.0.1:5180/api/auth/:path*'}]
  }
}
