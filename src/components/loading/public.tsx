import { Block, Fields, Repeat } from "./parts";
import "../landing-shell.css";

function Landing() {
  return (
    <div className="raciku-landing relative">
      <div className="absolute inset-x-0 top-0 border-b border-line">
        <div className="nav-row frame">
          <Block size="h-9 w-32" />
          <div className="hidden gap-6 lg:flex">
            <Repeat count={6}>
              <Block size="h-4 w-16" />
            </Repeat>
          </div>
          <Block size="size-9 lg:h-10 lg:w-40 lg:rounded-full" />
        </div>
      </div>
      <div className="intro">
        <Block size="h-9 w-80 rounded-full" />
        <div className="flex w-full max-w-2xl flex-col items-center gap-4 py-2">
          <Block size="h-11 w-4/5 md:h-14 md:w-11/12" />
          <Block size="h-11 w-full md:h-14 md:w-3/4" />
          <Block size="h-11 w-3/4 md:hidden" />
        </div>
        <div className="flex w-full max-w-lg flex-col items-center gap-3 py-1.5">
          <Block size="h-4 w-full" />
          <Block size="h-4 w-4/5" />
          <Block size="h-4 w-1/2 sm:hidden" />
        </div>
        <div className="actions">
          <Repeat count={2}>
            <Block size="rounded-full" />
          </Repeat>
        </div>
      </div>
    </div>
  );
}

function Auth({
  fields = 2,
  register = false,
  onboarding = false,
  verify = false,
}: {
  fields?: number;
  register?: boolean;
  onboarding?: boolean;
  verify?: boolean;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4 sm:p-6">
      <div className="grid w-full max-w-[980px] overflow-hidden rounded-[22px] border border-line bg-white lg:min-h-[600px] lg:grid-cols-[0.44fr_0.56fr]">
        <div className="grid h-40 place-items-center bg-brand-tint lg:h-auto">
          <Block size="size-16 rounded-full lg:size-24" />
        </div>
        <div className="flex flex-col justify-center px-6 py-8 sm:px-10 lg:px-14 lg:py-11">
          <div className="mx-auto w-full max-w-[390px] space-y-4">
            <Block size="h-4 w-32" />
            <Block size="mt-6 h-8 w-3/4" />
            <Block size="h-3 w-11/12" />
            {onboarding ? (
              <Block size="h-32" />
            ) : register ? (
              <>
                <Fields count={2} columns />
                <Fields count={1} />
                <Fields count={2} columns />
                <Block size="h-4 w-4/5" />
              </>
            ) : (
              <Fields count={fields} />
            )}
            <Block size="h-11" />
            {verify && <Block size="h-10" />}
            <Block size="mx-auto h-3 w-44" />
          </div>
        </div>
      </div>
    </div>
  );
}

function DocumentPage() {
  return (
    <div className="px-4 py-10">
      <div className="mx-auto max-w-[720px] space-y-5 rounded-2xl border border-line bg-white p-6 sm:p-9">
        <Block size="h-4 w-32" />
        <Block size="h-8 w-72" />
        <Repeat count={4}>
          <div className="space-y-3 py-2">
            <Block size="h-5 w-2/5" />
            <Block />
            <Block />
            <Block size="h-3 w-3/4" />
          </div>
        </Repeat>
      </div>
    </div>
  );
}

export const publicPages = {
  "/": Landing,
  "/login": Auth,
  "/register": () => <Auth register />,
  "/lupa-sandi": () => <Auth fields={1} />,
  "/reset-password": Auth,
  "/verifikasi-email": () => <Auth verify />,
  "/onboarding": () => <Auth onboarding />,
  "/syarat-ketentuan": DocumentPage,
  "/kebijakan-privasi": DocumentPage,
};
