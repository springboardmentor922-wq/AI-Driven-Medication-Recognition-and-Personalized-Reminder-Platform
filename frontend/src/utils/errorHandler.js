export function getErrorMessage(error) {

  if (
    error.code === 'ECONNABORTED' ||
    error.code === 'ETIMEDOUT'
  ) {
    return 'The server took too long to respond. Please try again.'
  }

  if (!error.response) {
    return 'Unable to connect to the server. Please check your connection and try again.'
  }

  const status = error.response.status

  const detail = error.response.data?.detail

  if (status >= 500) {
    return 'The server encountered an error. Please try again later.'
  }

  if (typeof detail === 'string') {
    return detail
  }

  if (Array.isArray(detail)) {
    return detail
      .map((item) =>
        item.msg || 'Invalid input'
      )
      .join(', ')
  }

  switch (status) {

    case 400:
      return 'The request could not be processed.'

    case 401:
      return 'Invalid credentials or expired session. Please sign in again.'

    case 403:
      return 'You do not have permission to perform this action.'

    case 404:
      return 'The requested information could not be found.'

    case 409:
      return 'This record already exists or conflicts with existing information.'

    case 422:
      return 'Please check the information you entered.'

    case 429:
      return 'Too many requests. Please try again later.'

    default:
      return 'Something went wrong. Please try again.'
  }
}