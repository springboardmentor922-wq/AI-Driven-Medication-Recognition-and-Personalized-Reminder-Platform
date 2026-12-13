import {
  useState,
  useEffect,
  useRef,
} from 'react'

import { Outlet } from 'react-router-dom'

import Sidebar from '../components/Sidebar'
import Header from '../components/Header'


export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] =
    useState(false)

  const menuButtonRef = useRef(null)


  function closeSidebar() {
  setSidebarOpen(false)

  requestAnimationFrame(() => {
    menuButtonRef.current?.focus()
  })
}


  useEffect(() => {
    if (!sidebarOpen) return

    const previousOverflow =
      document.body.style.overflow

    document.body.style.overflow = 'hidden'

   function handleKeyDown(event) {
  if (event.key === 'Escape') {
    setSidebarOpen(false)

    requestAnimationFrame(() => {
      menuButtonRef.current?.focus()
    })
  }
}

    function handleResize() {
      if (window.innerWidth >= 1024) {
        setSidebarOpen(false)
      }
    }

    window.addEventListener(
      'keydown',
      handleKeyDown
    )

    window.addEventListener(
      'resize',
      handleResize
    )

    return () => {
      document.body.style.overflow =
        previousOverflow

      window.removeEventListener(
        'keydown',
        handleKeyDown
      )

      window.removeEventListener(
        'resize',
        handleResize
      )
    }

  }, [sidebarOpen])


  return (
    <div className="min-h-screen bg-slate-50">

      <Sidebar
        isOpen={sidebarOpen}
        onClose={closeSidebar}
      />

      <div
        className="min-w-0 lg:pl-64"
        inert={sidebarOpen}
      >

        <Header
          onMenuClick={() => setSidebarOpen(true)}
          menuButtonRef={menuButtonRef}
          sidebarOpen={sidebarOpen}
        />

        <main
          id="main-content"
          className="mx-auto min-h-[calc(100vh-80px)] w-full min-w-0 max-w-screen-2xl p-4 sm:p-6 lg:p-8"
        >

          <Outlet />

        </main>

      </div>

    </div>
  )
}