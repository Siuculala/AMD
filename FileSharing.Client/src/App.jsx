
import {
    BrowserRouter,
    Routes,
    Route,
    NavLink
} from "react-router-dom";

import { CloudUpload } from "lucide-react";

import UploadPage from "./pages/UploadPage";
import DownloadPage from "./pages/DownloadPage";
import HistoryPage from "./pages/HistoryPage";

import "./App.css";

function App() {
    return (
        <BrowserRouter>
            <div className="app">
                <header className="navbar">
                    <NavLink to="/" className="brand">
                        <CloudUpload size={28} />
                        <span>FileShare</span>
                    </NavLink>

                    <nav className="nav-links">
                        <NavLink to="/" end>
                            Upload
                        </NavLink>

                        <NavLink to="/history">
                            History
                        </NavLink>
                    </nav>
                </header>

                <main className="main-content">
                    <Routes>
                        <Route
                            path="/"
                            element={<UploadPage />}
                        />

                        <Route
                            path="/history"
                            element={<HistoryPage />}
                        />

                        <Route
                            path="/f/:code"
                            element={<DownloadPage />}
                        />

                        <Route
                            path="*"
                            element={<h1>Page not found</h1>}
                        />
                    </Routes>
                </main>

                <footer className="footer">
                    FileShare | AMD201 | Group 03
                </footer>
            </div>
        </BrowserRouter>
    );
}

export default App;
