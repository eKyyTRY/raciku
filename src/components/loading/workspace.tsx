import { Block, Chart, Fields, Heading, Metrics, Panel, Pills, Repeat, Rows } from "./parts";

function Dashboard() {
  return (
    <>
      <Heading dashboard actions={4} />
      <Metrics count={5} />
      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-[0.95fr_1.12fr_1.08fr]">
        <Panel>
          <Block size="h-5 w-36" />
          <Block size="mx-auto my-7 size-40 rounded-full" />
          <Rows count={2} />
        </Panel>
        <Panel>
          <Block size="h-5 w-40" />
          <div className="grid grid-cols-3 gap-2">
            <Repeat count={3}>
              <Block size="h-32 rounded-2xl" />
            </Repeat>
          </div>
          <Rows count={3} />
        </Panel>
        <div className="md:col-span-2 xl:col-span-1">
          <Chart />
        </div>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <Panel>
          <Rows count={3} />
        </Panel>
        <Panel>
          <Rows count={3} />
        </Panel>
      </div>
    </>
  );
}

function Cashier() {
  return (
    <>
      <Heading eyebrow />
      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[1.45fr_0.85fr]">
        <Panel>
          <div className="flex flex-wrap gap-2">
            <Block size="h-11 min-w-40 flex-1 rounded-full" />
            <Pills count={4} />
          </div>
          <Block size="h-3 w-4/5" />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <Repeat count={9}>
              <div className="min-w-0 space-y-3 rounded-2xl border border-line p-2 min-[360px]:p-3">
                <div className="flex items-center justify-between">
                  <Block size="size-11 rounded-xl" />
                  <Block size="size-9 rounded-full" />
                </div>
                <Block size="h-3 w-11/12" />
                <Block size="h-3 w-2/3" />
                <Block size="h-3 w-1/2" />
              </div>
            </Repeat>
          </div>
        </Panel>
        <Panel>
          <Block size="h-6 w-40" />
          <Pills />
          <Block size="h-28 rounded-xl" />
          <Rows count={3} />
          <Fields count={2} />
          <Block size="h-12 rounded-full" />
        </Panel>
      </div>
    </>
  );
}

function Menu({ modifier = false }: { modifier?: boolean }) {
  return (
    <>
      <Heading eyebrow />
      <Block size="mt-5 h-[54px] w-64 rounded-full" />
      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[0.85fr_1.35fr]">
        <Panel>
          {modifier && <Block size="h-5 w-28" />}
          <Block size="h-10 rounded-full" />
          <Pills />
          <Rows icon count={modifier ? 3 : 7} />
        </Panel>
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {!modifier && <Block size="size-14 rounded-xl" />}
            <div className="min-w-24 flex-1 space-y-2">
              <Block size="h-5 w-3/4" />
              <Block size="h-3 w-1/2" />
            </div>
            <Pills wide count={1} />
          </div>
          {!modifier && <Metrics compact count={4} />}
          <Block size="h-4 w-36" />
          <Rows count={modifier ? 3 : 5} />
          {modifier && (
            <>
              <Block size="h-20 rounded-xl" />
              <Pills />
            </>
          )}
        </Panel>
      </div>
    </>
  );
}

function Editor({ modifier = false }: { modifier?: boolean }) {
  return (
    <div className="py-5 sm:py-7">
      <Block size="my-3 h-4 w-36" />
      <Block size="mt-5 h-10 w-80" />
      <div className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(340px,30%)]">
        <div className="space-y-5">
          <Panel>
            <Block size="h-6 w-36" />
            <Fields count={modifier ? 1 : 2} columns={!modifier} />
            {modifier ? (
              <>
                <Block size="h-4 w-56" />
                <Block size="h-12 w-60 rounded-full" />
                <Pills count={2} wide />
              </>
            ) : (
              <Block size="h-28 rounded-2xl" />
            )}
          </Panel>
          <Panel>
            <Block size="h-6 w-44" />
            {modifier ? (
              <Fields count={4} columns />
            ) : (
              <>
                <Block size="h-[54px] rounded-full" />
                <Rows count={3} />
              </>
            )}
          </Panel>
        </div>
        <Panel>
          <Block size="h-6 w-44" />
          <Fields count={2} />
          {modifier ? <Rows count={4} icon /> : <Block size="h-16 rounded-xl" />}
          <Block size="h-11 rounded-full" />
          <Block size="h-11 rounded-full" />
        </Panel>
      </div>
    </div>
  );
}

function Stock() {
  return (
    <>
      <Heading actions={2} />
      <Metrics count={4} />
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_320px]">
        <Panel>
          <Block size="h-5 w-40" />
          <Block size="h-10 rounded-full" />
          <Rows icon count={7} />
        </Panel>
        <Panel>
          <Block size="h-5 w-48" />
          <Rows count={5} />
        </Panel>
      </div>
    </>
  );
}

function Finance() {
  return (
    <>
      <Heading actions={2} />
      <Panel className="mt-4">
        <Block size="h-4 w-44" />
        <Pills wide count={4} />
      </Panel>
      <Block size="mt-4 h-[54px] w-80 rounded-full" />
      <Metrics count={5} />
      <div className="mt-5">
        <Pills count={7} />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <Panel>
          <Block size="h-5 w-44" />
          <Rows />
        </Panel>
        <Chart />
      </div>
    </>
  );
}

function Report() {
  return (
    <>
      <Heading>
        <Block size="h-[54px] w-60 rounded-full" />
      </Heading>
      <Metrics count={4} />
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.35fr_0.85fr]">
        <Chart />
        <Panel>
          <Block size="h-5 w-44" />
          <Rows />
        </Panel>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <Chart />
        <Panel>
          <Rows />
        </Panel>
      </div>
    </>
  );
}

function Pricing() {
  return (
    <>
      <Heading />
      <div className="mt-5 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <Panel>
          <Fields count={1} />
          <Block size="h-24 rounded-2xl" />
          <div className="grid gap-2.5 sm:grid-cols-3">
            <Repeat count={3}>
              <Block size="h-28 rounded-2xl" />
            </Repeat>
          </div>
          <Fields count={2} columns />
        </Panel>
        <div className="space-y-4">
          <Chart />
          <Panel>
            <Rows count={3} />
          </Panel>
        </div>
      </div>
    </>
  );
}

function Accounts() {
  return (
    <>
      <Heading>
        <Block size="h-11 w-[380px] rounded-full" />
      </Heading>
      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[0.95fr_1.25fr]">
        <Panel>
          <Block size="h-6 w-44" />
          <Fields count={4} columns />
          <Rows count={4} icon />
        </Panel>
        <Panel>
          <Block size="h-6 w-48" />
          <Repeat count={3}>
            <Block size="h-32 rounded-2xl" />
          </Repeat>
        </Panel>
      </div>
    </>
  );
}

function Settings() {
  return (
    <>
      <Heading />
      <div className="card mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <Block size="h-10 w-60" />
        <Pills count={1} wide />
      </div>
      <div className="mt-5 grid gap-4 xl:grid-cols-[240px_minmax(0,1fr)]">
        <Panel>
          <div className="flex flex-wrap gap-2 xl:flex-col">
            <Repeat count={6}>
              <Block size="h-11 w-24 rounded-xl xl:w-full" />
            </Repeat>
          </div>
        </Panel>
        <Panel>
          <Block size="h-6 w-44" />
          <Fields count={6} columns />
          <Block size="h-48 rounded-xl" />
          <Pills count={1} wide />
        </Panel>
      </div>
    </>
  );
}

function Assistant({ demo }: { demo?: boolean }) {
  if (demo)
    return (
      <Panel className="mx-auto my-8 max-w-[560px]">
        <Block size="mx-auto size-12" />
        <Block size="mx-auto h-7 w-4/5" />
        <Block />
        <Block />
        <div className="flex justify-center">
          <Pills wide count={2} />
        </div>
      </Panel>
    );
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-168px)] max-w-[840px] flex-col gap-5 lg:min-h-[calc(100dvh-116px)]">
      <div className="flex items-center gap-3 border-b border-line pb-3">
        <Block size="size-9" />
        <Block size="h-5 w-36" />
      </div>
      <div className="my-auto space-y-5">
        <Block size="mx-auto size-12 rounded-2xl" />
        <Block size="mx-auto h-7 w-3/5" />
        <div className="grid gap-2 sm:grid-cols-2">
          <Repeat count={4}>
            <Block size="h-20 rounded-2xl" />
          </Repeat>
        </div>
      </div>
      <Block size="h-14 rounded-2xl" />
    </div>
  );
}

export const workspacePages = {
  "/dashboard": Dashboard,
  "/kasir": Cashier,
  "/stok": Stock,
  "/menu": Menu,
  "/menu/tambah": Editor,
  "/menu/modifier": () => <Menu modifier />,
  "/menu/modifier/tambah": () => <Editor modifier />,
  "/keuangan": Finance,
  "/laporan": Report,
  "/pricing": Pricing,
  "/pengaturan": Settings,
  "/akses": Accounts,
  "/ai": Assistant,
};

export function workspaceKey(path: string) {
  if (/^\/menu\/modifier\/[^/]+\/edit$/.test(path)) return "/menu/modifier/tambah";
  return Object.hasOwn(workspacePages, path) ? (path as keyof typeof workspacePages) : null;
}
