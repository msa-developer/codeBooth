"use client";

import { Flex } from "@chakra-ui/react";
import { useState } from "react";
import SlideBar from "@/components/SlideBar";
import CodingArea from "@/components/CodingArea";

const Collaborate = () => {
  const [data, setData] = useState([]);

  return (
    <Flex
      className="workspace"
      minH="100dvh"
      h={{ base: "auto", md: "100dvh" }}
      direction={{ base: "column", md: "row" }}
      bg="canvas"
    >
      <SlideBar data={data} />
      <CodingArea setUsers={setData} />
    </Flex>
  );
};

export default Collaborate;
