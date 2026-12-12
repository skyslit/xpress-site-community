let loggingOut = false

export const markLoggingOut = () => {
  loggingOut = true
}

export const isLoggingOut = () => loggingOut

export const clearLoggingOut = () => {
  loggingOut = false
}
