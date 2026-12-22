# Repository Guidelines

This workspace currently contains only this guide. Git has not been initialized. Use the following conventions as starting points and update this guide as the project takes shape.

## Project Structure

For a single project, place source files in `src/`, automated tests in `tests/`, and static resources in `assets/`. Create directories only when needed. If the workspace grows to contain independent exercises, give each a descriptive folder such as `binary-search/` and keep its code, tests, and setup instructions together.

## Build, Test, and Development Commands

No build system, runtime, or test runner is configured yet. When adding the first runnable code, document the required runtime version, dependency installation steps, and exact commands for running and testing it in `README.md`. Specify which directory to run each command from. Verify the instructions from a clean copy before submitting.

## Coding Style and Naming

Follow the chosen language’s standard formatter and indentation rules. Use consistent indentation within each file. Choose names that describe behavior, such as `find_first_match` in Python. Commit shared formatter and linter settings alongside the code they govern.

## Testing Guidelines

No framework or coverage threshold has been selected. Follow the test runner’s file discovery rules. Name tests after the behavior they verify, such as `test_empty_input_returns_no_match`. Cover typical inputs and boundary cases. Include a regression test with each bug fix when feasible.

## Commits and Pull Requests

There is no commit history to establish a local convention. Use short, imperative subjects such as `Handle empty input in binary search`. Keep each commit focused on one change.

In pull requests, explain the change, link related issues, and list the checks you ran with their results. Include screenshots for visible interface changes.
