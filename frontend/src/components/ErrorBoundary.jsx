import { Component } from 'react'

import {
  Pill,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react'


export default class ErrorBoundary extends Component {

  constructor(props) {
    super(props)

    this.state = {
      hasError: false,
    }
  }


  static getDerivedStateFromError() {
    return {
      hasError: true,
    }
  }


  componentDidCatch() {
    console.error('PillSync encountered a rendering error.')
  }


  render() {

    if (this.state.hasError) {

      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-5">

          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg">

            <div className="flex items-center justify-center gap-2 text-teal-700">

              <Pill size={30} />

              <h1 className="text-2xl font-bold">
                PillSync
              </h1>

            </div>

            <div className="mx-auto mt-8 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">

              <AlertTriangle size={32} />

            </div>

            <h2 className="mt-5 text-xl font-bold">
              Something went wrong
            </h2>

            <p className="mt-3 text-sm leading-relaxed text-slate-500">
              PillSync encountered an unexpected problem.
              Please reload the application and try again.
            </p>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 font-semibold text-white hover:bg-teal-700"
            >

              <RefreshCw size={18} />

              Reload Application

            </button>

          </div>

        </div>
      )
    }

    return this.props.children
  }
}