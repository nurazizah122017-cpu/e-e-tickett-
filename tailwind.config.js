/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./resources/**/*.blade.php",
    "./resources/**/*.js",
    "./resources/**/*.vue",
  ],
  theme: {
    extend: {
      colors: {
        'nv-green': '#76b900',
        'nv-green-dark': '#5a8d00',
        'nv-dark': '#000000',
        'nv-dark-elevated': '#1a1a1a',
        'nv-soft': '#f7f7f7',
        'nv-hairline': '#cccccc',
        'nv-hairline-strong': '#5e5e5e',
        'nv-body': '#1a1a1a',
        'nv-mute': '#757575',
        'success-deep': '#3f8500',
      },
      borderRadius: {
        'sm': '2px',
      }
    },
  },
  plugins: [],
}
