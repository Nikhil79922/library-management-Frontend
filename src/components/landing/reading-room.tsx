import { Logo } from "@/components/brand";
import { Lamp } from "@/components/motion/lamp";
import { SpineWall } from "./spine-wall";

/**
 * A whole screen of the landing's reading room: the drifting shelves under the lamp, the logo above, and
 * whatever is passed in set low on the left like the landing's own headline. For the pages a visitor
 * lands on by accident (not found, something broke), so they still feel like Folio.
 */
export function ReadingRoom({ children, role }: { children: React.ReactNode; role?: "alert" }) {
  return (
    <Lamp className="flex min-h-dvh flex-col" rest={[0.62, 0.38]}>
      <SpineWall rows={4} />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-[1] h-[85%] bg-linear-to-t from-paper via-paper/85 via-50% to-transparent sm:h-3/4 sm:via-paper/65" />
      <header className="relative z-10 mx-auto flex h-16 w-full max-w-[88rem] items-center px-5 sm:h-20 sm:px-8 lg:px-12">
        <Logo />
      </header>
      <main role={role} className="relative z-10 mx-auto flex w-full max-w-[88rem] flex-1 flex-col justify-end px-5 pb-14 pt-24 sm:px-8 sm:pb-20 lg:px-12">
        {children}
      </main>
    </Lamp>
  );
}
