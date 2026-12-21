import {describe,it,expect} from "vitest";
import {render,screen} from "@testing-library/react";
import App from "./App";
describe("PillSync",()=>{it("shows login without an access token",()=>{localStorage.removeItem("pillsync_access");render(<App/>);expect(screen.getByText("Welcome back")).toBeInTheDocument();});});
